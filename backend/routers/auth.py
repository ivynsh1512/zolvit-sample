"""Firebase authentication sync, verification emails, password reset, and admin bootstrap."""
from __future__ import annotations

import hmac
import secrets
import string
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from auth.firebase_auth import (
    generate_password_reset_link,
    generate_verification_link,
    get_current_user,
    log_audit_event,
    security,
    set_user_role_claim,
    verify_firebase_token,
)
from config import settings
from database import get_db
from schemas import (
    AdminBootstrapRequest,
    FirebaseSyncRequest,
    PasswordResetRequest,
    UserOut,
)
from services.email_service import enqueue_and_send_email
from services.razorpay_service import REFEREE_BONUS

router = APIRouter(prefix="/auth", tags=["auth"])


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def gen_referral_code(name: str) -> str:
    base = "".join(c for c in (name or "USER").upper() if c.isalpha())[:4] or "USER"
    suffix = "".join(secrets.choice(string.digits) for _ in range(4))
    return f"{base}{suffix}"


def _validate_optional_phone(phone: Optional[str]) -> str:
    if not phone or not phone.strip():
        return ""
    digits = "".join(ch for ch in phone.strip() if ch.isdigit())
    if len(digits) != 10:
        raise HTTPException(status_code=400, detail="Phone number must be 10 digits")
    return digits


@router.post("/sync", response_model=UserOut)
async def sync_firebase_user(
    body: FirebaseSyncRequest,
    bg: BackgroundTasks,
    credentials_obj: Optional[HTTPAuthorizationCredentials] = Depends(security),
):
    """Sync authenticated Firebase user into MongoDB (create or link safely)."""
    if not credentials_obj or not credentials_obj.credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")

    decoded = await verify_firebase_token(credentials_obj.credentials)
    uid = decoded["uid"]
    email = (decoded.get("email") or "").lower().strip()
    if not email:
        raise HTTPException(status_code=400, detail="Firebase account must have an email")
    email_verified = bool(decoded.get("email_verified", False))

    db = get_db()
    existing = await db.users.find_one({"firebase_uid": uid}, {"_id": 0, "password_hash": 0})
    if existing:
        if existing.get("account_status") == "deleted" or existing.get("disabled"):
            raise HTTPException(status_code=403, detail="Account is disabled or deleted")
        if existing.get("email_verified") != email_verified:
            await db.users.update_one(
                {"id": existing["id"]},
                {"$set": {"email_verified": email_verified, "updated_at": utcnow_iso()}},
            )
            existing["email_verified"] = email_verified
        return UserOut(**existing)

    # Safe legacy linking ONLY when Firebase email is verified
    if email_verified:
        legacy = await db.users.find_one(
            {
                "email": email,
                "firebase_uid": {"$in": [None, ""]},
                "account_status": {"$ne": "deleted"},
            },
            {"_id": 0, "password_hash": 0},
        )
        if legacy:
            await db.users.update_one(
                {"id": legacy["id"], "firebase_uid": {"$in": [None, ""]}},
                {
                    "$set": {
                        "firebase_uid": uid,
                        "email_verified": True,
                        "linked_at": utcnow_iso(),
                    }
                },
            )
            legacy["firebase_uid"] = uid
            legacy["email_verified"] = True
            await log_audit_event(uid, "legacy_account_linked", "user", legacy["id"])
            return UserOut(**legacy)

    # Prevent duplicate email collision with an already-linked account
    email_owner = await db.users.find_one({"email": email}, {"_id": 0, "firebase_uid": 1})
    if email_owner:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists. Sign in with your verified method.",
        )

    display_name = (body.name or decoded.get("name") or email.split("@")[0]).strip()
    if len(display_name) < 2:
        display_name = "Zolvit User"
    phone = _validate_optional_phone(body.phone)

    ref_code = gen_referral_code(display_name)
    for _ in range(10):
        if not await db.users.find_one({"referral_code": ref_code}):
            break
        ref_code = gen_referral_code(display_name)

    user_id = str(uuid.uuid4())
    welcome_credit = 0
    referrer_id = None
    if body.referral_code:
        rc = body.referral_code.strip().upper()
        referrer = await db.users.find_one(
            {"referral_code": rc, "account_status": {"$ne": "deleted"}},
            {"_id": 0, "id": 1},
        )
        if referrer and referrer["id"] != user_id:
            referrer_id = referrer["id"]
            welcome_credit = REFEREE_BONUS

    now = utcnow_iso()
    user_doc = {
        "id": user_id,
        "firebase_uid": uid,
        "name": display_name,
        "email": email,
        "phone": phone,
        "role": "user",
        "email_verified": email_verified,
        "referral_code": ref_code,
        "referred_by": referrer_id,
        "wallet_balance": welcome_credit,
        "first_paid_order_done": False,
        "push_token": None,
        "account_status": "active",
        "created_at": now,
        "updated_at": now,
    }
    await db.users.insert_one(user_doc)

    if welcome_credit:
        await db.wallet_transactions.insert_one(
            {
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "amount": welcome_credit,
                "type": "credit",
                "reason": f"Welcome bonus from referral code {body.referral_code.strip().upper()}",
                "created_at": now,
            }
        )

    bg.add_task(
        enqueue_and_send_email,
        "welcome",
        email,
        display_name,
        f"welcome:{user_id}",
        {"referral_code": ref_code},
    )

    user_doc.pop("_id", None)
    return UserOut(**user_doc)


@router.get("/me", response_model=UserOut)
async def auth_me(user: dict = Depends(get_current_user)):
    return UserOut(**user)


@router.post("/send-verification")
async def send_verification_email(
    bg: BackgroundTasks, user: dict = Depends(get_current_user)
):
    """Generate Firebase email verification link and send branded email via Resend."""
    if user.get("email_verified"):
        return {"status": "already_verified"}
    link = await generate_verification_link(user["email"])
    bg.add_task(
        enqueue_and_send_email,
        "email_verification",
        user["email"],
        user.get("name"),
        f"verify:{user['firebase_uid']}:{uuid.uuid4().hex[:8]}",
        {"action_url": link},
    )
    return {"status": "sent"}


@router.post("/password-reset")
async def request_password_reset(body: PasswordResetRequest, bg: BackgroundTasks):
    """Generate Firebase password reset link and send branded email via Resend (always returns ok)."""
    email = body.email.lower().strip()
    db = get_db()
    user = await db.users.find_one(
        {"email": email, "account_status": {"$ne": "deleted"}},
        {"_id": 0, "id": 1, "name": 1, "email": 1},
    )
    if user:
        try:
            link = await generate_password_reset_link(email)
            bg.add_task(
                enqueue_and_send_email,
                "password_reset",
                email,
                user.get("name"),
                f"pwreset:{user['id']}:{uuid.uuid4().hex[:8]}",
                {"action_url": link},
            )
        except Exception:
            pass
    return {"status": "ok", "message": "If an account exists for this email, a reset link has been sent."}


@router.post("/bootstrap-admin")
async def bootstrap_initial_admin(
    body: AdminBootstrapRequest,
    user: dict = Depends(get_current_user),
):
    """One-time initial admin bootstrap for explicitly authorized Firebase UID."""
    if not settings.ADMIN_BOOTSTRAP_UID or not settings.ADMIN_BOOTSTRAP_SECRET:
        raise HTTPException(status_code=403, detail="Admin bootstrap is disabled")
    if not hmac.compare_digest(body.bootstrap_secret, settings.ADMIN_BOOTSTRAP_SECRET):
        raise HTTPException(status_code=403, detail="Invalid bootstrap secret")
    if user["firebase_uid"] != settings.ADMIN_BOOTSTRAP_UID:
        raise HTTPException(status_code=403, detail="Unauthorized bootstrap UID")

    db = get_db()
    existing_admin = await db.users.find_one(
        {"role": {"$in": ["admin", "super_admin"]}, "account_status": {"$ne": "deleted"}}
    )
    if existing_admin:
        raise HTTPException(status_code=409, detail="Initial administrator already bootstrapped")

    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"role": "super_admin", "updated_at": utcnow_iso()}},
    )
    await set_user_role_claim(user["firebase_uid"], "super_admin")
    await log_audit_event(
        user["firebase_uid"], "admin_bootstrap", "user", user["id"], {"role": "super_admin"}
    )
    return {"status": "bootstrapped", "role": "super_admin"}
