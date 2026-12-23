"""Secure Razorpay payment processing, webhook verification, and atomic wallet/referral integrity."""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import razorpay
from fastapi import HTTPException

from config import settings
from database import get_db

logger = logging.getLogger("zolvit.payments")

REFERRAL_REWARD = 100
REFEREE_BONUS = 50
ORDER_STAGES = [
    "Order Placed",
    "Documents Received",
    "Under Process",
    "Filed / Submitted",
    "Completed",
]

_rzp_client: Optional[razorpay.Client] = None


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_razorpay_client() -> razorpay.Client:
    """Return configured Razorpay client or raise 503 if unconfigured."""
    global _rzp_client
    if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
        raise HTTPException(
            status_code=503,
            detail="Payment gateway is not configured",
        )
    if _rzp_client is None:
        _rzp_client = razorpay.Client(
            auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
        )
    return _rzp_client


def verify_payment_signature_hmac(
    razorpay_order_id: str, razorpay_payment_id: str, razorpay_signature: str
) -> bool:
    """Verify Razorpay payment signature using official HMAC-SHA256. Never accepts mock signatures."""
    if not settings.RAZORPAY_KEY_SECRET:
        return False
    if not razorpay_order_id or not razorpay_payment_id or not razorpay_signature:
        return False
    if razorpay_signature.startswith("mock_sig_"):
        return False

    message = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
    expected = hmac.new(
        settings.RAZORPAY_KEY_SECRET.encode("utf-8"), message, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, razorpay_signature)


def verify_webhook_signature(raw_body: bytes, signature: str) -> bool:
    """Verify Razorpay webhook X-Razorpay-Signature against raw request body."""
    if not settings.RAZORPAY_WEBHOOK_SECRET or not signature:
        return False
    expected = hmac.new(
        settings.RAZORPAY_WEBHOOK_SECRET.encode("utf-8"), raw_body, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature)


async def debit_wallet_atomic(user_id: str, amount: int, order_id: str) -> bool:
    """Atomically debit user wallet only if balance >= amount."""
    if amount <= 0:
        return True
    db = get_db()
    updated = await db.users.find_one_and_update(
        {"id": user_id, "wallet_balance": {"$gte": amount}},
        {"$inc": {"wallet_balance": -amount}},
        return_document=True,
    )
    if not updated:
        return False
    await db.wallet_transactions.insert_one(
        {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "amount": -amount,
            "type": "debit",
            "reason": f"Used on order {order_id[:8].upper()}",
            "order_id": order_id,
            "created_at": utcnow_iso(),
        }
    )
    return True


async def create_razorpay_order_for_order(
    order: Dict[str, Any], user: Dict[str, Any]
) -> Dict[str, Any]:
    """Create a Razorpay order for an existing unpaid internal order."""
    if order.get("payment_status") == "paid":
        raise HTTPException(status_code=400, detail="Order is already paid")
    if int(order.get("amount", 0)) <= 0:
        raise HTTPException(
            status_code=400, detail="Order amount is zero — no payment needed"
        )

    client = get_razorpay_client()
    try:
        rzp_order = await asyncio.to_thread(
            client.order.create,
            {
                "amount": int(order["amount"]) * 100,
                "currency": "INR",
                "receipt": order["id"][:30],
                "payment_capture": 1,
                "notes": {
                    "internal_order_id": order["id"],
                    "service": order["service_name"],
                    "user_id": user["id"],
                    "firebase_uid": user.get("firebase_uid", ""),
                },
            },
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Razorpay order creation failed: %s", exc)
        raise HTTPException(status_code=502, detail="Payment gateway error")

    rzp_order_id = rzp_order["id"]
    db = get_db()
    await db.orders.update_one(
        {"id": order["id"]},
        {
            "$set": {
                "razorpay_order_id": rzp_order_id,
                "updated_at": utcnow_iso(),
            }
        },
    )
    return {
        "razorpay_order_id": rzp_order_id,
        "razorpay_key_id": settings.RAZORPAY_KEY_ID,
        "amount": int(order["amount"]) * 100,
        "currency": "INR",
        "order_id": order["id"],
        "service_name": order["service_name"],
        "user": {
            "name": user["name"],
            "email": user["email"],
            "contact": user.get("phone", ""),
        },
        "checkout_url": f"/api/payments/checkout/{order['id']}",
        "live": True,
    }


async def finalize_paid_order(
    order_id: str,
    razorpay_payment_id: str,
    razorpay_signature: str,
    source: str = "verify",
) -> Dict[str, Any]:
    """Atomically transition an order to paid exactly once and process referral reward."""
    db = get_db()
    now = utcnow_iso()
    timeline_entry = {
        "stage": ORDER_STAGES[1],
        "at": now,
        "note": f"Payment received ({source})",
    }

    updated_order = await db.orders.find_one_and_update(
        {"id": order_id, "payment_status": {"$ne": "paid"}},
        {
            "$set": {
                "payment_status": "paid",
                "razorpay_payment_id": razorpay_payment_id,
                "razorpay_signature": razorpay_signature,
                "status": ORDER_STAGES[1],
                "paid_at": now,
                "updated_at": now,
            },
            "$push": {"timeline": timeline_entry},
        },
        return_document=True,
    )

    if not updated_order:
        existing = await db.orders.find_one({"id": order_id}, {"_id": 0})
        if not existing:
            raise HTTPException(status_code=404, detail="Order not found")
        return {"order": existing, "newly_paid": False, "referrer": None}

    updated_order.pop("_id", None)

    await db.payment_logs.insert_one(
        {
            "id": str(uuid.uuid4()),
            "order_id": order_id,
            "user_id": updated_order["user_id"],
            "razorpay_order_id": updated_order.get("razorpay_order_id"),
            "razorpay_payment_id": razorpay_payment_id,
            "amount": updated_order.get("amount"),
            "currency": "INR",
            "status": "paid",
            "source": source,
            "created_at": now,
        }
    )

    # Atomic first-paid-order referral reward
    referrer_info = None
    first_paid_user = await db.users.find_one_and_update(
        {"id": updated_order["user_id"], "first_paid_order_done": {"$ne": True}},
        {"$set": {"first_paid_order_done": True}},
        return_document=False,
    )
    if first_paid_user and first_paid_user.get("referred_by"):
        ref_id = first_paid_user["referred_by"]
        referrer = await db.users.find_one_and_update(
            {"id": ref_id, "account_status": {"$ne": "deleted"}},
            {"$inc": {"wallet_balance": REFERRAL_REWARD}},
            return_document=True,
        )
        if referrer:
            await db.wallet_transactions.insert_one(
                {
                    "id": str(uuid.uuid4()),
                    "user_id": ref_id,
                    "amount": REFERRAL_REWARD,
                    "type": "credit",
                    "reason": f"Referral reward — {first_paid_user['name']} made first paid order",
                    "order_id": order_id,
                    "created_at": now,
                }
            )
            referrer_info = referrer

    return {"order": updated_order, "newly_paid": True, "referrer": referrer_info}


def build_invoice_payload(order: Dict[str, Any]) -> Dict[str, Any]:
    """Build invoice payload using verified configurable company settings (no hardcoded fake GSTIN)."""
    invoice_no = f"INV-{order['id'][:8].upper()}"
    base = float(order.get("base_amount", order["amount"]))
    credits = float(order.get("credits_used", 0))
    final = float(order["amount"])

    gst_rate = settings.GST_RATE_PERCENT
    if settings.COMPANY_GSTIN and gst_rate > 0:
        divisor = 1.0 + (gst_rate / 100.0)
        subtotal = round(base / divisor, 2)
        tax_total = round(base - subtotal, 2)
        cgst = round(tax_total / 2, 2)
        sgst = round(tax_total - cgst, 2)
    else:
        subtotal = round(base, 2)
        cgst = 0.0
        sgst = 0.0

    return {
        "invoice_no": invoice_no,
        "order_id": order["id"],
        "issued_at": order.get("paid_at") or order.get("updated_at"),
        "company": {
            "name": settings.COMPANY_NAME,
            "address": settings.COMPANY_ADDRESS,
            "gstin": settings.COMPANY_GSTIN or None,
            "email": settings.COMPANY_EMAIL,
            "phone": settings.COMPANY_PHONE,
        },
        "customer": {
            "name": order["user_name"],
            "email": order["user_email"],
            "phone": order.get("user_phone", ""),
        },
        "items": [
            {
                "description": order["service_name"],
                "qty": 1,
                "rate": subtotal,
                "amount": subtotal,
            }
        ],
        "subtotal": subtotal,
        "gst_rate_percent": gst_rate if settings.COMPANY_GSTIN else 0,
        "cgst": cgst,
        "sgst": sgst,
        "credits_applied": credits,
        "total": final,
        "payment_method": "Razorpay" if final > 0 else "Wallet Credits",
        "razorpay_payment_id": order.get("razorpay_payment_id"),
    }
