"""Razorpay payment order creation, signature verification, and hosted checkout."""
from __future__ import annotations

import hashlib
import html
import hmac
import json
import time
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from fastapi.responses import HTMLResponse

from auth.firebase_auth import get_current_user
from config import settings
from database import get_db
from schemas import PaymentCreateOrderRequest, PaymentVerify
from services.email_service import enqueue_and_send_email
from services.notifications_service import send_push_to_user
from services.razorpay_service import (
    REFERRAL_REWARD,
    create_razorpay_order_for_order,
    finalize_paid_order,
    verify_payment_signature_hmac,
)

router = APIRouter(prefix="/payments", tags=["payments"])


def _checkout_secret() -> bytes:
    # Derive ephemeral-safe HMAC key from Razorpay key secret (never hardcoded fallback in prod)
    key = settings.RAZORPAY_KEY_SECRET or settings.FIREBASE_PROJECT_ID
    return hashlib.sha256(f"zolvit-checkout:{key}".encode("utf-8")).digest()


def create_checkout_token(order_id: str, user_id: str, ttl_seconds: int = 1800) -> str:
    exp = int(time.time()) + ttl_seconds
    payload = f"{order_id}:{user_id}:{exp}"
    sig = hmac.new(_checkout_secret(), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}:{sig}"


def verify_checkout_token(token: str, expected_order_id: str) -> str:
    parts = token.split(":")
    if len(parts) != 4:
        raise HTTPException(status_code=401, detail="Invalid checkout token")
    oid, uid, exp_str, sig = parts
    if oid != expected_order_id:
        raise HTTPException(status_code=401, detail="Checkout token order mismatch")
    try:
        if int(exp_str) < int(time.time()):
            raise HTTPException(status_code=401, detail="Checkout token expired")
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid checkout token")

    expected_sig = hmac.new(
        _checkout_secret(), f"{oid}:{uid}:{exp_str}".encode("utf-8"), hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(expected_sig, sig):
        raise HTTPException(status_code=401, detail="Invalid checkout token signature")
    return uid


async def _dispatch_post_payment_notifications(
    bg: BackgroundTasks, result: dict, payment_id: str
) -> None:
    if not result.get("newly_paid"):
        return
    order = result["order"]
    order_id = order["id"]

    bg.add_task(
        enqueue_and_send_email,
        "payment_successful",
        order["user_email"],
        order["user_name"],
        f"pay_ok:{order_id}",
        {
            "order_id": order_id,
            "order_ref": order_id[:8].upper(),
            "service_name": order["service_name"],
            "amount": order["amount"],
            "payment_id": payment_id,
        },
    )
    bg.add_task(
        send_push_to_user,
        order["user_id"],
        "Payment received",
        f"Your booking for {order['service_name']} is confirmed.",
        {"type": "order_paid", "order_id": order_id},
    )

    referrer = result.get("referrer")
    if referrer:
        bg.add_task(
            enqueue_and_send_email,
            "referral_reward",
            referrer["email"],
            referrer["name"],
            f"ref_reward:{order_id}",
            {"amount": REFERRAL_REWARD, "referee_name": order["user_name"]},
        )
        bg.add_task(
            send_push_to_user,
            referrer["id"],
            "Referral reward credited",
            f"You earned INR {REFERRAL_REWARD} from {order['user_name']}'s first order.",
            {"type": "referral_reward"},
        )


@router.post("/create-order")
async def payment_create_order(
    body: PaymentCreateOrderRequest,
    bg: BackgroundTasks,
    user: dict = Depends(get_current_user),
):
    db = get_db()
    order = await db.orders.find_one({"id": body.order_id}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")

    res = await create_razorpay_order_for_order(order, user)
    bg.add_task(
        enqueue_and_send_email,
        "payment_initiated",
        user["email"],
        user["name"],
        f"pay_init:{order['id']}:{res['razorpay_order_id']}",
        {
            "order_id": order["id"],
            "order_ref": order["id"][:8].upper(),
            "service_name": order["service_name"],
            "amount": order["amount"],
        },
    )
    return res


@router.post("/verify")
async def payment_verify(
    body: PaymentVerify,
    bg: BackgroundTasks,
    user: dict = Depends(get_current_user),
):
    db = get_db()
    order = await db.orders.find_one({"id": body.order_id}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    if order.get("payment_status") == "paid":
        return {"status": "success", "message": "Order already paid"}

    if not verify_payment_signature_hmac(
        order.get("razorpay_order_id", ""),
        body.razorpay_payment_id,
        body.razorpay_signature,
    ):
        bg.add_task(
            enqueue_and_send_email,
            "payment_failed",
            user["email"],
            user["name"],
            f"pay_fail:{order['id']}:{body.razorpay_payment_id}",
            {
                "order_id": order["id"],
                "order_ref": order["id"][:8].upper(),
                "service_name": order["service_name"],
                "amount": order["amount"],
                "reason": "Signature verification failed.",
            },
        )
        raise HTTPException(status_code=400, detail="Invalid payment signature")

    result = await finalize_paid_order(
        body.order_id, body.razorpay_payment_id, body.razorpay_signature, source="api_verify"
    )
    await _dispatch_post_payment_notifications(bg, result, body.razorpay_payment_id)
    return {"status": "success", "message": "Payment verified successfully"}


@router.get("/checkout-token")
async def payment_checkout_token(
    order_id: str = Query(...), user: dict = Depends(get_current_user)
):
    db = get_db()
    order = await db.orders.find_one({"id": order_id}, {"_id": 0, "user_id": 1})
    if not order or order["user_id"] != user["id"]:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"token": create_checkout_token(order_id, user["id"])}


@router.get("/checkout/{order_id}", response_class=HTMLResponse)
async def payment_checkout_page(order_id: str, t: str):
    uid = verify_checkout_token(t, order_id)
    db = get_db()
    order = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not order or order["user_id"] != uid:
        raise HTTPException(status_code=404, detail="Order not found")
    user = await db.users.find_one({"id": uid}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if not order.get("razorpay_order_id"):
        created = await create_razorpay_order_for_order(order, user)
        order["razorpay_order_id"] = created["razorpay_order_id"]

    esc = html.escape
    rzp_opts = json.dumps(
        {
            "key": settings.RAZORPAY_KEY_ID,
            "amount": int(order["amount"]) * 100,
            "currency": "INR",
            "name": settings.COMPANY_NAME,
            "description": order["service_name"],
            "order_id": order["razorpay_order_id"],
            "prefill": {
                "name": user["name"],
                "email": user["email"],
                "contact": user.get("phone", ""),
            },
            "theme": {"color": "#10b981"},
        }
    )

    page = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pay · {esc(settings.COMPANY_NAME)}</title>
<style>
body{{font-family:-apple-system,Segoe UI,sans-serif;margin:0;background:#f4f4f5;color:#09090b;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px}}
.card{{background:#fff;border:1px solid #e4e4e7;border-radius:16px;padding:24px;max-width:420px;width:100%;text-align:center}}
.amt{{font-size:34px;font-weight:800;margin:16px 0}}
button{{background:#059669;color:#fff;border:0;border-radius:12px;padding:14px 24px;font-size:16px;font-weight:700;cursor:pointer;width:100%}}
.ok{{background:#d1fae5;color:#065f46;padding:14px;border-radius:10px;margin-top:14px;font-weight:600}}
.err{{background:#fee2e2;color:#991b1b;padding:14px;border-radius:10px;margin-top:14px;font-weight:600}}
</style>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
</head><body>
<div class="card">
  <h2>{esc(order["service_name"])}</h2>
  <p>Order #{esc(order["id"][:8].upper())}</p>
  <div class="amt">INR {int(order["amount"]):,}</div>
  <button id="pay-btn" onclick="launch()">Pay INR {int(order["amount"]):,}</button>
  <div id="status"></div>
</div>
<script>
const BASE_OPTS = {rzp_opts};
function launch() {{
  const opts = Object.assign({{}}, BASE_OPTS, {{
    handler: async function(resp) {{
      document.getElementById("pay-btn").disabled = true;
      document.getElementById("status").innerHTML = "<div class='ok'>Verifying payment...</div>";
      const r = await fetch("/api/payments/verify-token", {{
        method: "POST",
        headers: {{"Content-Type": "application/json"}},
        body: JSON.stringify({{
          token: {json.dumps(t)},
          order_id: {json.dumps(order_id)},
          razorpay_payment_id: resp.razorpay_payment_id,
          razorpay_signature: resp.razorpay_signature
        }})
      }});
      const data = await r.json();
      if (r.ok) {{
        document.getElementById("status").innerHTML = "<div class='ok'>Payment verified! You may close this window.</div>";
      }} else {{
        document.getElementById("status").innerHTML = "<div class='err'>" + (data.detail || "Verification failed") + "</div>";
        document.getElementById("pay-btn").disabled = false;
      }}
    }}
  }});
  new Razorpay(opts).open();
}}
window.addEventListener("load", () => setTimeout(launch, 350));
</script>
</body></html>"""
    return HTMLResponse(content=page)


@router.post("/verify-token")
async def payment_verify_token(payload: dict, bg: BackgroundTasks):
    token = str(payload.get("token", ""))
    order_id = str(payload.get("order_id", ""))
    uid = verify_checkout_token(token, order_id)

    db = get_db()
    order = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not order or order["user_id"] != uid:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.get("payment_status") == "paid":
        return {"status": "success", "already_paid": True}

    pid = str(payload.get("razorpay_payment_id", ""))
    sig = str(payload.get("razorpay_signature", ""))
    if not verify_payment_signature_hmac(order.get("razorpay_order_id", ""), pid, sig):
        raise HTTPException(status_code=400, detail="Invalid signature")

    result = await finalize_paid_order(order_id, pid, sig, source="hosted_checkout")
    await _dispatch_post_payment_notifications(bg, result, pid)
    return {"status": "success"}
