"""Server-side RBAC admin endpoints with pagination, audit logging, and cache invalidation."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query

from auth.firebase_auth import (
    get_admin_user,
    log_audit_event,
    require_roles,
    set_user_role_claim,
)
from database import get_db
from schemas import (
    AdminRoleAssignRequest,
    AssignExpert,
    ConsultationStatusUpdate,
    ExpertCreate,
    ExpertUpdate,
    OrderStatusUpdate,
    ServicePatch,
    ServiceUpsert,
    SupportTicketUpdate,
)
from services.cache_service import public_cache
from services.email_service import enqueue_and_send_email, process_due_email_retries
from services.notifications_service import send_push_to_user

router = APIRouter(prefix="/admin", tags=["admin"])


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def utcnow_iso() -> str:
    return utcnow().isoformat()


@router.get("/stats")
async def admin_stats(admin: dict = Depends(get_admin_user)):
    db = get_db()
    total_orders = await db.orders.count_documents({})
    paid_orders = await db.orders.count_documents({"payment_status": "paid"})
    pending_orders = await db.orders.count_documents({"payment_status": "pending"})
    completed_orders = await db.orders.count_documents({"status": "Completed"})
    pipeline = [
        {"$match": {"payment_status": "paid"}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
    ]
    revenue_doc = await db.orders.aggregate(pipeline).to_list(1)
    total_revenue = revenue_doc[0]["total"] if revenue_doc else 0
    total_users = await db.users.count_documents(
        {"role": "user", "account_status": {"$ne": "deleted"}}
    )
    return {
        "total_orders": total_orders,
        "paid_orders": paid_orders,
        "pending_orders": pending_orders,
        "completed_orders": completed_orders,
        "total_revenue": total_revenue,
        "total_users": total_users,
    }


@router.get("/orders")
async def admin_list_orders(
    status: Optional[str] = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    admin: dict = Depends(get_admin_user),
):
    db = get_db()
    q = {"status": status} if status else {}
    return (
        await db.orders.find(q, {"_id": 0})
        .sort("created_at", -1)
        .skip(offset)
        .limit(limit)
        .to_list(limit)
    )


@router.patch("/orders/{order_id}/status")
async def admin_update_order(
    order_id: str,
    body: OrderStatusUpdate,
    bg: BackgroundTasks,
    admin: dict = Depends(get_admin_user),
):
    db = get_db()
    order = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    now = utcnow_iso()
    timeline_entry = {"stage": body.status, "at": now, "note": body.note or ""}
    await db.orders.update_one(
        {"id": order_id},
        {
            "$set": {"status": body.status, "updated_at": now},
            "$push": {"timeline": timeline_entry},
        },
    )

    await log_audit_event(
        admin.get("firebase_uid") or admin["id"],
        "order_status_updated",
        "order",
        order_id,
        {"from": order.get("status"), "to": body.status},
    )

    template = "application_completed" if body.status == "Completed" else "status_changed"
    bg.add_task(
        enqueue_and_send_email,
        template,
        order["user_email"],
        order["user_name"],
        f"status:{order_id}:{body.status}:{now[:19]}",
        {
            "order_id": order_id,
            "order_ref": order_id[:8].upper(),
            "service_name": order["service_name"],
            "status": body.status,
            "note": body.note or "",
        },
    )
    bg.add_task(
        send_push_to_user,
        order["user_id"],
        f"Order update: {body.status}",
        f"{order['service_name']} is now {body.status}",
        {"type": "status_change", "order_id": order_id},
    )
    return await db.orders.find_one({"id": order_id}, {"_id": 0})


@router.get("/users")
async def admin_list_users(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    admin: dict = Depends(get_admin_user),
):
    db = get_db()
    return (
        await db.users.find(
            {"account_status": {"$ne": "deleted"}}, {"_id": 0, "password_hash": 0}
        )
        .sort("created_at", -1)
        .skip(offset)
        .limit(limit)
        .to_list(limit)
    )


@router.patch("/users/{user_id}/role")
async def admin_assign_role(
    user_id: str,
    body: AdminRoleAssignRequest,
    admin: dict = Depends(require_roles("super_admin")),
):
    db = get_db()
    target = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    await db.users.update_one(
        {"id": user_id}, {"$set": {"role": body.role, "updated_at": utcnow_iso()}}
    )
    if target.get("firebase_uid"):
        await set_user_role_claim(target["firebase_uid"], body.role)
    await log_audit_event(
        admin.get("firebase_uid") or admin["id"],
        "role_assigned",
        "user",
        user_id,
        {"new_role": body.role},
    )
    return {"status": "ok", "role": body.role}


@router.get("/consultations")
async def admin_consultations(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    admin: dict = Depends(get_admin_user),
):
    db = get_db()
    return (
        await db.consultations.find({}, {"_id": 0})
        .sort("created_at", -1)
        .skip(offset)
        .limit(limit)
        .to_list(limit)
    )


@router.patch("/consultations/{cid}")
async def admin_update_consultation(
    cid: str, body: ConsultationStatusUpdate, admin: dict = Depends(get_admin_user)
):
    db = get_db()
    res = await db.consultations.update_one(
        {"id": cid}, {"$set": {"status": body.status, "updated_at": utcnow_iso()}}
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Consultation not found")
    return {"status": "ok"}


@router.get("/experts")
async def admin_list_experts(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    admin: dict = Depends(get_admin_user),
):
    db = get_db()
    return await db.experts.find({}, {"_id": 0}).skip(offset).limit(limit).to_list(limit)


@router.post("/experts")
async def admin_create_expert(body: ExpertCreate, admin: dict = Depends(get_admin_user)):
    db = get_db()
    eid = str(uuid.uuid4())
    doc = {
        "id": eid,
        **body.model_dump(),
        "available": True,
        "rating": 4.8,
        "orders_completed": 0,
        "created_at": utcnow_iso(),
    }
    await db.experts.insert_one(doc)
    doc.pop("_id", None)
    public_cache.invalidate_prefix("experts:")
    return doc


@router.patch("/experts/{eid}")
async def admin_update_expert(
    eid: str, body: ExpertUpdate, admin: dict = Depends(get_admin_user)
):
    db = get_db()
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if updates:
        updates["updated_at"] = utcnow_iso()
        await db.experts.update_one({"id": eid}, {"$set": updates})
        public_cache.invalidate_prefix("experts:")
    expert = await db.experts.find_one({"id": eid}, {"_id": 0})
    if not expert:
        raise HTTPException(status_code=404, detail="Expert not found")
    return expert


@router.delete("/experts/{eid}")
async def admin_delete_expert(eid: str, admin: dict = Depends(get_admin_user)):
    db = get_db()
    await db.experts.delete_one({"id": eid})
    public_cache.invalidate_prefix("experts:")
    return {"status": "deleted"}


@router.patch("/orders/{order_id}/assign")
async def admin_assign_expert(
    order_id: str,
    body: AssignExpert,
    bg: BackgroundTasks,
    admin: dict = Depends(get_admin_user),
):
    db = get_db()
    order = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    expert = await db.experts.find_one({"id": body.expert_id}, {"_id": 0})
    if not expert:
        raise HTTPException(status_code=404, detail="Expert not found")

    now = utcnow_iso()
    await db.orders.update_one(
        {"id": order_id},
        {
            "$set": {
                "assigned_expert_id": expert["id"],
                "assigned_expert_name": expert["name"],
                "assigned_expert_role": expert["role"],
                "updated_at": now,
            }
        },
    )
    await log_audit_event(
        admin.get("firebase_uid") or admin["id"],
        "expert_assigned",
        "order",
        order_id,
        {"expert_id": expert["id"]},
    )
    bg.add_task(
        send_push_to_user,
        order["user_id"],
        f"Expert assigned: {expert['name']}",
        f"{expert['name']} ({expert['role']}) will handle your {order['service_name']}.",
        {"type": "expert_assigned", "order_id": order_id},
    )
    bg.add_task(
        enqueue_and_send_email,
        "expert_assigned",
        order["user_email"],
        order["user_name"],
        f"expert:{order_id}:{expert['id']}",
        {
            "order_id": order_id,
            "order_ref": order_id[:8].upper(),
            "service_name": order["service_name"],
            "expert_name": expert["name"],
            "expert_role": expert["role"],
        },
    )
    return await db.orders.find_one({"id": order_id}, {"_id": 0})


@router.post("/services")
async def admin_create_service(body: ServiceUpsert, admin: dict = Depends(get_admin_user)):
    db = get_db()
    if await db.services.find_one({"slug": body.slug}):
        raise HTTPException(status_code=400, detail="Slug already exists")
    sid = str(uuid.uuid4())
    doc = {"id": sid, **body.model_dump(), "created_at": utcnow_iso()}
    await db.services.insert_one(doc)
    doc.pop("_id", None)
    public_cache.invalidate_prefix("services:")
    return doc


@router.patch("/services/{slug}")
async def admin_update_service(
    slug: str, body: ServicePatch, admin: dict = Depends(get_admin_user)
):
    db = get_db()
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if updates:
        updates["updated_at"] = utcnow_iso()
        await db.services.update_one({"slug": slug}, {"$set": updates})
        public_cache.invalidate_prefix("services:")
    svc = await db.services.find_one({"slug": slug}, {"_id": 0})
    if not svc:
        raise HTTPException(status_code=404, detail="Service not found")
    return svc


@router.delete("/services/{slug}")
async def admin_delete_service(slug: str, admin: dict = Depends(get_admin_user)):
    db = get_db()
    await db.services.delete_one({"slug": slug})
    public_cache.invalidate_prefix("services:")
    return {"status": "deleted"}


@router.get("/emails")
async def admin_list_email_jobs(
    status: Optional[str] = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    admin: dict = Depends(get_admin_user),
):
    db = get_db()
    q = {"status": status} if status else {}
    return (
        await db.email_jobs.find(q, {"_id": 0, "html": 0})
        .sort("created_at", -1)
        .skip(offset)
        .limit(limit)
        .to_list(limit)
    )


@router.post("/emails/retry-due")
async def admin_retry_due_emails(admin: dict = Depends(get_admin_user)):
    processed = await process_due_email_retries()
    return {"retried": processed}


@router.patch("/support/{ticket_id}")
async def admin_update_support_ticket(
    ticket_id: str,
    body: SupportTicketUpdate,
    bg: BackgroundTasks,
    admin: dict = Depends(get_admin_user),
):
    db = get_db()
    ticket = await db.support_tickets.find_one({"id": ticket_id}, {"_id": 0})
    if not ticket:
        raise HTTPException(status_code=404, detail="Support ticket not found")
    await db.support_tickets.update_one(
        {"id": ticket_id},
        {"$set": {"status": body.status, "admin_note": body.note or "", "updated_at": utcnow_iso()}},
    )
    bg.add_task(
        enqueue_and_send_email,
        "support_updated",
        ticket["user_email"],
        ticket.get("user_name"),
        f"ticket_upd:{ticket_id}:{body.status}",
        {"ticket_ref": ticket_id[:8].upper(), "status": body.status, "note": body.note or ""},
    )
    return {"status": "ok"}


@router.get("/analytics")
async def admin_analytics(admin: dict = Depends(get_admin_user)):
    """Aggregate 7-day revenue, top services, and category counts using MongoDB pipelines."""
    db = get_db()
    now = utcnow()
    seven_days_ago = (now - timedelta(days=6)).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()

    rev_pipeline = [
        {"$match": {"payment_status": "paid", "updated_at": {"$gte": seven_days_ago}}},
        {"$project": {"day": {"$substr": ["$updated_at", 0, 10]}, "amount": 1}},
        {"$group": {"_id": "$day", "revenue": {"$sum": "$amount"}}},
    ]
    rev_map = {r["_id"]: r["revenue"] for r in await db.orders.aggregate(rev_pipeline).to_list(10)}
    days = []
    for i in range(6, -1, -1):
        day = now - timedelta(days=i)
        iso_day = day.strftime("%Y-%m-%d")
        days.append({"date": day.strftime("%a"), "revenue": rev_map.get(iso_day, 0)})

    top_pipeline = [
        {"$match": {"payment_status": "paid"}},
        {"$group": {"_id": "$service_name", "count": {"$sum": 1}, "revenue": {"$sum": "$amount"}}},
        {"$sort": {"revenue": -1}},
        {"$limit": 5},
    ]
    top = [
        {"name": r["_id"], "count": r["count"], "revenue": r["revenue"]}
        for r in await db.orders.aggregate(top_pipeline).to_list(5)
    ]

    cat_pipeline = [
        {"$lookup": {"from": "services", "localField": "service_slug", "foreignField": "slug", "as": "svc"}},
        {"$unwind": "$svc"},
        {"$group": {"_id": "$svc.category", "count": {"$sum": 1}}},
    ]
    by_cat = [
        {"category": r["_id"], "count": r["count"]}
        for r in await db.orders.aggregate(cat_pipeline).to_list(20)
    ]

    leads_count = await db.consultations.count_documents({})
    new_leads = await db.consultations.count_documents({"status": "new"})
    return {
        "revenue_7d": days,
        "top_services": top,
        "by_category": by_cat,
        "leads_total": leads_count,
        "leads_new": new_leads,
    }
