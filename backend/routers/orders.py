"""Order creation, tracking, chat messages, and invoice endpoints."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query

from auth.firebase_auth import ADMIN_ROLES, get_current_user
from database import get_db
from schemas import ChatMessage, DocumentsUpdate, OrderCreate
from services.email_service import enqueue_and_send_email
from services.notifications_service import send_push_to_user
from services.razorpay_service import (
    ORDER_STAGES,
    build_invoice_payload,
    debit_wallet_atomic,
)

router = APIRouter(prefix="/orders", tags=["orders"])


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _sanitize_doc_metadata(docs: list) -> list:
    sanitized = []
    for d in docs[:20]:
        sanitized.append(
            {
                "id": d.id,
                "name": d.name[:160],
                "required_for": d.required_for[:120],
                "object_key": d.object_key,
                "uri": d.uri if (d.uri and not d.uri.startswith("data:")) else None,
                "type": d.type,
                "size": d.size,
                "mime": d.mime,
            }
        )
    return sanitized


@router.post("")
async def create_order(
    body: OrderCreate,
    bg: BackgroundTasks,
    user: dict = Depends(get_current_user),
):
    db = get_db()
    svc = await db.services.find_one({"id": body.service_id}, {"_id": 0}) or await db.services.find_one(
        {"slug": body.service_id}, {"_id": 0}
    )
    if not svc:
        raise HTTPException(status_code=404, detail="Service not found")

    base_amount = int(svc["price"])
    order_id = str(uuid.uuid4())
    credits_used = 0
    if body.apply_credits:
        fresh_user = await db.users.find_one({"id": user["id"]}, {"_id": 0, "wallet_balance": 1})
        balance = int((fresh_user or {}).get("wallet_balance", 0))
        desired_credits = min(balance, base_amount)
        if desired_credits > 0:
            debited = await debit_wallet_atomic(user["id"], desired_credits, order_id)
            if not debited:
                raise HTTPException(status_code=409, detail="Insufficient wallet balance; please retry")
            credits_used = desired_credits

    final_amount = base_amount - credits_used
    now = utcnow_iso()
    timeline = [{"stage": ORDER_STAGES[0], "at": now, "note": "Order created"}]
    order_doc = {
        "id": order_id,
        "user_id": user["id"],
        "user_firebase_uid": user.get("firebase_uid"),
        "user_name": user["name"],
        "user_email": user["email"],
        "user_phone": user.get("phone", ""),
        "service_id": svc["id"],
        "service_slug": svc["slug"],
        "service_name": svc["name"],
        "amount": final_amount,
        "base_amount": base_amount,
        "credits_used": credits_used,
        "status": ORDER_STAGES[0],
        "payment_status": "paid" if final_amount == 0 else "pending",
        "paid_at": now if final_amount == 0 else None,
        "razorpay_order_id": None,
        "razorpay_payment_id": None,
        "documents": _sanitize_doc_metadata(body.documents),
        "notes": (body.notes or "")[:1000],
        "timeline": timeline,
        "created_at": now,
        "updated_at": now,
    }
    await db.orders.insert_one(order_doc)
    order_doc.pop("_id", None)

    bg.add_task(
        enqueue_and_send_email,
        "order_created",
        user["email"],
        user["name"],
        f"order_created:{order_id}",
        {
            "order_id": order_id,
            "order_ref": order_id[:8].upper(),
            "service_name": svc["name"],
            "amount": final_amount,
        },
    )
    return order_doc


@router.get("")
async def list_my_orders(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: dict = Depends(get_current_user),
):
    db = get_db()
    return (
        await db.orders.find({"user_id": user["id"]}, {"_id": 0})
        .sort("created_at", -1)
        .skip(offset)
        .limit(limit)
        .to_list(limit)
    )


@router.get("/{order_id}")
async def get_order(order_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    order = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if user.get("role") not in ADMIN_ROLES and order["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    return order


@router.patch("/{order_id}/documents")
async def update_documents(
    order_id: str,
    body: DocumentsUpdate,
    bg: BackgroundTasks,
    user: dict = Depends(get_current_user),
):
    db = get_db()
    order = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")

    sanitized = _sanitize_doc_metadata(body.documents)
    await db.orders.update_one(
        {"id": order_id},
        {"$set": {"documents": sanitized, "updated_at": utcnow_iso()}},
    )
    bg.add_task(
        enqueue_and_send_email,
        "documents_uploaded",
        user["email"],
        user["name"],
        f"docs_uploaded:{order_id}:{len(sanitized)}",
        {
            "order_id": order_id,
            "order_ref": order_id[:8].upper(),
            "service_name": order["service_name"],
            "document_count": len(sanitized),
        },
    )
    return {"status": "ok", "count": len(sanitized)}


@router.get("/{order_id}/messages")
async def list_messages(
    order_id: str,
    limit: int = Query(default=100, ge=1, le=500),
    user: dict = Depends(get_current_user),
):
    db = get_db()
    order = await db.orders.find_one({"id": order_id}, {"_id": 0, "user_id": 1})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if user.get("role") not in ADMIN_ROLES and order["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    return (
        await db.chat_messages.find({"order_id": order_id}, {"_id": 0})
        .sort("created_at", 1)
        .limit(limit)
        .to_list(limit)
    )


@router.post("/orders/{order_id}/messages", include_in_schema=False)
@router.post("/{order_id}/messages")
async def send_message(
    order_id: str,
    body: ChatMessage,
    bg: BackgroundTasks,
    user: dict = Depends(get_current_user),
):
    db = get_db()
    order = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if user.get("role") not in ADMIN_ROLES and order["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")

    msg = {
        "id": str(uuid.uuid4()),
        "order_id": order_id,
        "sender_id": user["id"],
        "sender_name": user["name"],
        "sender_role": user.get("role", "user"),
        "text": body.text.strip(),
        "created_at": utcnow_iso(),
    }
    await db.chat_messages.insert_one(msg)
    msg.pop("_id", None)

    if user.get("role") in ADMIN_ROLES:
        bg.add_task(
            send_push_to_user,
            order["user_id"],
            f"Message from {user['name']}",
            body.text[:80],
            {"type": "chat_message", "order_id": order_id},
        )
    return msg


@router.get("/{order_id}/invoice")
async def get_invoice(order_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    order = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if user.get("role") not in ADMIN_ROLES and order["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    if order.get("payment_status") != "paid":
        raise HTTPException(status_code=400, detail="Invoice available only after payment")
    return build_invoice_payload(order)
