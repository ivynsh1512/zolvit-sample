"""Verified webhook receivers for Razorpay and Resend with idempotent event deduplication."""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from fastapi import APIRouter, BackgroundTasks, HTTPException, Request

from database import get_db
from services.email_service import (
    enqueue_and_send_email,
    handle_resend_webhook_event,
    verify_resend_webhook_signature,
)
from services.notifications_service import send_push_to_user
from services.razorpay_service import (
    REFERRAL_REWARD,
    finalize_paid_order,
    verify_webhook_signature,
)

logger = logging.getLogger("zolvit.webhooks")
router = APIRouter(prefix="/webhooks", tags=["webhooks"])


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@router.post("/razorpay")
async def razorpay_webhook(request: Request, bg: BackgroundTasks):
    """Verify raw-body Razorpay webhook signature and process payment/refund events idempotently."""
    raw_body = await request.body()
    sig = request.headers.get("X-Razorpay-Signature", "")
    if not verify_webhook_signature(raw_body, sig):
        raise HTTPException(status_code=401, detail="Invalid webhook signature")

    event = json.loads(raw_body.decode("utf-8"))
    event_id = request.headers.get("X-Razorpay-Event-Id") or f"rzp:{event.get('event')}:{event.get('created_at')}"
    event_type = event.get("event", "")

    db = get_db()
    try:
        await db.webhook_events.insert_one(
            {
                "event_id": event_id,
                "provider": "razorpay",
                "event_type": event_type,
                "created_at": utcnow_iso(),
            }
        )
    except Exception:
        return {"status": "duplicate_ignored", "event_id": event_id}

    payload = event.get("payload") or {}
    payment_entity = (payload.get("payment") or {}).get("entity") or {}
    rzp_order_id = payment_entity.get("order_id")
    rzp_payment_id = payment_entity.get("id")

    if event_type in ("payment.captured", "order.paid") and rzp_order_id:
        order = await db.orders.find_one({"razorpay_order_id": rzp_order_id}, {"_id": 0})
        if order:
            result = await finalize_paid_order(
                order["id"], rzp_payment_id or "", sig, source=f"webhook:{event_type}"
            )
            if result.get("newly_paid"):
                bg.add_task(
                    enqueue_and_send_email,
                    "payment_successful",
                    order["user_email"],
                    order["user_name"],
                    f"pay_ok:{order['id']}",
                    {
                        "order_id": order["id"],
                        "order_ref": order["id"][:8].upper(),
                        "service_name": order["service_name"],
                        "amount": order["amount"],
                        "payment_id": rzp_payment_id or "",
                    },
                )
                bg.add_task(
                    send_push_to_user,
                    order["user_id"],
                    "Payment received",
                    f"Your booking for {order['service_name']} is confirmed.",
                    {"type": "order_paid", "order_id": order["id"]},
                )
                referrer = result.get("referrer")
                if referrer:
                    bg.add_task(
                        enqueue_and_send_email,
                        "referral_reward",
                        referrer["email"],
                        referrer["name"],
                        f"ref_reward:{order['id']}",
                        {"amount": REFERRAL_REWARD, "referee_name": order["user_name"]},
                    )
    elif event_type == "payment.failed" and rzp_order_id:
        order = await db.orders.find_one({"razorpay_order_id": rzp_order_id}, {"_id": 0})
        if order and order.get("payment_status") != "paid":
            await db.orders.update_one(
                {"id": order["id"], "payment_status": {"$ne": "paid"}},
                {"$set": {"payment_status": "failed", "updated_at": utcnow_iso()}},
            )
            bg.add_task(
                enqueue_and_send_email,
                "payment_failed",
                order["user_email"],
                order["user_name"],
                f"pay_fail:{order['id']}:{rzp_payment_id or event_id}",
                {
                    "order_id": order["id"],
                    "order_ref": order["id"][:8].upper(),
                    "service_name": order["service_name"],
                    "amount": order["amount"],
                    "reason": payment_entity.get("error_description") or "Payment failed",
                },
            )
    elif event_type in ("refund.created", "refund.processed"):
        refund_entity = (payload.get("refund") or {}).get("entity") or {}
        pay_id = refund_entity.get("payment_id")
        if pay_id:
            await db.orders.update_one(
                {"razorpay_payment_id": pay_id},
                {"$set": {"payment_status": "refunded", "updated_at": utcnow_iso()}},
            )

    return {"status": "processed", "event_id": event_id}


@router.post("/resend")
async def resend_webhook(request: Request):
    """Verify Resend/Svix webhook signature and update email_jobs delivery tracking."""
    raw_body = await request.body()
    svix_id = request.headers.get("svix-id", "")
    svix_ts = request.headers.get("svix-timestamp", "")
    svix_sig = request.headers.get("svix-signature", "")
    if not verify_resend_webhook_signature(raw_body, svix_id, svix_ts, svix_sig):
        raise HTTPException(status_code=401, detail="Invalid Resend webhook signature")

    event = json.loads(raw_body.decode("utf-8"))
    return await handle_resend_webhook_event(event)
