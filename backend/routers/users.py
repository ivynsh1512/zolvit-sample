"""User profile, push token, wallet, referral, and secure account deletion."""
from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query

from auth.firebase_auth import (
    get_current_user,
    log_audit_event,
    revoke_and_disable_firebase_user,
)
from database import get_db
from schemas import ProfileUpdateRequest, PushTokenUpdate, UserOut
from services.email_service import enqueue_and_send_email
from services.razorpay_service import REFEREE_BONUS, REFERRAL_REWARD

router = APIRouter(prefix="/users", tags=["users"])


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@router.patch("/me", response_model=UserOut)
async def update_profile(body: ProfileUpdateRequest, user: dict = Depends(get_current_user)):
    updates = {"updated_at": utcnow_iso()}
    if body.name is not None:
        updates["name"] = body.name.strip()
    if body.phone is not None:
        digits = "".join(ch for ch in body.phone.strip() if ch.isdigit())
        if body.phone.strip() and len(digits) != 10:
            raise HTTPException(status_code=400, detail="Phone number must be 10 digits")
        updates["phone"] = digits

    db = get_db()
    await db.users.update_one({"id": user["id"]}, {"$set": updates})
    updated = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})
    return UserOut(**updated)


@router.post("/push-token")
async def update_push_token(body: PushTokenUpdate, user: dict = Depends(get_current_user)):
    if not body.push_token.startswith("ExponentPushToken"):
        raise HTTPException(status_code=400, detail="Invalid push token")
    db = get_db()
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"push_token": body.push_token, "updated_at": utcnow_iso()}},
    )
    return {"status": "ok"}


@router.delete("/me")
async def delete_my_account(bg: BackgroundTasks, user: dict = Depends(get_current_user)):
    """Anonymize PII, revoke Firebase access, and send confirmation email."""
    db = get_db()
    now = utcnow_iso()
    original_email = user["email"]
    original_name = user.get("name")
    anonymized_email = f"deleted-{user['id']}@deleted.wadhwaniassociates.local"

    await db.users.update_one(
        {"id": user["id"]},
        {
            "$set": {
                "name": "Deleted User",
                "email": anonymized_email,
                "phone": "",
                "push_token": None,
                "referral_code": None,
                "deleted_at": now,
                "account_status": "deleted",
                "disabled": True,
                "updated_at": now,
            }
        },
    )
    await db.notifications.delete_many({"user_id": user["id"]})
    await db.wallet_transactions.update_many(
        {"user_id": user["id"]}, {"$set": {"user_deleted": True}}
    )
    if user.get("firebase_uid"):
        await revoke_and_disable_firebase_user(user["firebase_uid"])

    await log_audit_event(user.get("firebase_uid") or user["id"], "account_deleted", "user", user["id"])
    bg.add_task(
        enqueue_and_send_email,
        "account_deleted",
        original_email,
        original_name,
        f"delete:{user['id']}",
        {},
    )
    return {"status": "deleted"}


@router.get("/me/referral")
async def my_referral(user: dict = Depends(get_current_user)):
    """Return user referral summary using optimized single-pass queries."""
    db = get_db()
    referees = await db.users.find(
        {"referred_by": user["id"], "account_status": {"$ne": "deleted"}},
        {"_id": 0, "id": 1, "name": 1, "created_at": 1, "first_paid_order_done": 1},
    ).to_list(200)
    paid_count = sum(1 for r in referees if r.get("first_paid_order_done"))
    sanitized_referees = [
        {"name": r["name"], "created_at": r.get("created_at")} for r in referees
    ]
    return {
        "code": user.get("referral_code"),
        "wallet_balance": user.get("wallet_balance", 0),
        "referral_reward": REFERRAL_REWARD,
        "referee_bonus": REFEREE_BONUS,
        "referees": sanitized_referees,
        "total_referees": len(sanitized_referees),
        "successful_paid": paid_count,
    }


@router.get("/me/wallet")
async def my_wallet(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: dict = Depends(get_current_user),
):
    db = get_db()
    txns = (
        await db.wallet_transactions.find({"user_id": user["id"]}, {"_id": 0})
        .sort("created_at", -1)
        .skip(offset)
        .limit(limit)
        .to_list(limit)
    )
    return {"balance": user.get("wallet_balance", 0), "transactions": txns}
