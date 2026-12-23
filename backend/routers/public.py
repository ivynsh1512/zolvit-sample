"""Public catalogue, consultations, support tickets, and experts endpoints."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from auth.firebase_auth import get_current_user
from database import get_db
from schemas import ConsultationRequest, SupportTicketCreate
from seed_data import KNOWLEDGE_ARTICLES, PACKAGES, TESTIMONIALS
from services.cache_service import public_cache
from services.email_service import enqueue_and_send_email

router = APIRouter(tags=["public"])


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@router.get("/packages")
async def get_packages():
    return PACKAGES


@router.get("/testimonials")
async def get_testimonials():
    return TESTIMONIALS


@router.get("/knowledge")
async def list_knowledge():
    return [{k: v for k, v in a.items() if k != "body"} for a in KNOWLEDGE_ARTICLES]


@router.get("/knowledge/{article_id}")
async def get_article(article_id: str):
    art = next((a for a in KNOWLEDGE_ARTICLES if a["id"] == article_id), None)
    if not art:
        raise HTTPException(status_code=404, detail="Not found")
    return art


@router.get("/experts")
async def list_experts():
    cached = public_cache.get("experts:available")
    if cached is not None:
        return cached
    db = get_db()
    items = await db.experts.find({"available": True}, {"_id": 0}).limit(100).to_list(100)
    public_cache.set("experts:available", items, ttl_seconds=300)
    return items


@router.post("/consultations")
async def create_consultation(body: ConsultationRequest, bg: BackgroundTasks):
    db = get_db()
    cid = str(uuid.uuid4())
    doc = {
        "id": cid,
        **body.model_dump(),
        "status": "new",
        "created_at": utcnow_iso(),
    }
    await db.consultations.insert_one(doc)
    if body.email:
        bg.add_task(
            enqueue_and_send_email,
            "consultation_booked",
            str(body.email),
            body.name,
            f"consult:{cid}",
            {"service_interest": body.service_interest or ""},
        )
    return {
        "status": "received",
        "id": cid,
        "message": "Our expert will call you back shortly.",
    }


@router.post("/support/tickets")
async def create_support_ticket(
    body: SupportTicketCreate,
    bg: BackgroundTasks,
    user: dict = Depends(get_current_user),
):
    db = get_db()
    tid = str(uuid.uuid4())
    now = utcnow_iso()
    doc = {
        "id": tid,
        "user_id": user["id"],
        "user_name": user["name"],
        "user_email": user["email"],
        "subject": body.subject.strip(),
        "message": body.message.strip(),
        "order_id": body.order_id,
        "status": "open",
        "created_at": now,
        "updated_at": now,
    }
    await db.support_tickets.insert_one(doc)
    doc.pop("_id", None)
    bg.add_task(
        enqueue_and_send_email,
        "support_received",
        user["email"],
        user["name"],
        f"support_new:{tid}",
        {"ticket_ref": tid[:8].upper()},
    )
    return doc


@router.get("/support/tickets")
async def list_my_support_tickets(user: dict = Depends(get_current_user)):
    db = get_db()
    return (
        await db.support_tickets.find({"user_id": user["id"]}, {"_id": 0})
        .sort("created_at", -1)
        .limit(50)
        .to_list(50)
    )
