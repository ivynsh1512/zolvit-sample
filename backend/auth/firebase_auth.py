"""Firebase Admin SDK authentication, RBAC, and audit logging."""
from __future__ import annotations

import asyncio
import json
import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Dict, Optional, Set

import firebase_admin
from firebase_admin import auth as fb_auth
from firebase_admin import credentials
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from config import settings
from database import get_db

logger = logging.getLogger("zolvit.auth")
security = HTTPBearer(auto_error=False)

VALID_ROLES: Set[str] = {"user", "customer", "expert", "support", "admin", "super_admin"}
ADMIN_ROLES: Set[str] = {"admin", "super_admin"}
STAFF_ROLES: Set[str] = {"expert", "support", "admin", "super_admin"}

_firebase_app: Optional[firebase_admin.App] = None


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_firebase_app() -> firebase_admin.App:
    """Initialize Firebase Admin SDK once for project wadhwani-assosiates."""
    global _firebase_app
    if _firebase_app is not None:
        return _firebase_app
    if firebase_admin._apps:
        _firebase_app = firebase_admin.get_app()
        return _firebase_app

    sa_raw = settings.FIREBASE_SERVICE_ACCOUNT_JSON.strip()
    cred = None
    if sa_raw:
        if sa_raw.startswith("{"):
            sa_dict = json.loads(sa_raw)
            if sa_dict.get("project_id") != settings.FIREBASE_PROJECT_ID:
                raise RuntimeError(
                    f"Service account project_id mismatch: expected {settings.FIREBASE_PROJECT_ID}"
                )
            cred = credentials.Certificate(sa_dict)
        elif os.path.exists(sa_raw):
            cred = credentials.Certificate(sa_raw)
        else:
            raise RuntimeError("FIREBASE_SERVICE_ACCOUNT_JSON is neither valid JSON nor an existing file path")
    else:
        cred = credentials.ApplicationDefault()

    _firebase_app = firebase_admin.initialize_app(
        cred, options={"projectId": settings.FIREBASE_PROJECT_ID}
    )
    logger.info("Firebase Admin SDK initialized for project %s", settings.FIREBASE_PROJECT_ID)
    return _firebase_app


def is_firebase_configured() -> bool:
    """Return True if Firebase Admin credentials are available."""
    return bool(
        settings.FIREBASE_SERVICE_ACCOUNT_JSON.strip()
        or os.environ.get("GOOGLE_APPLICATION_CREDENTIALS")
        or firebase_admin._apps
    )


async def verify_firebase_token(id_token: str) -> Dict[str, Any]:
    """Verify Firebase ID token signature, expiry, revocation, and project claim."""
    try:
        app = get_firebase_app()
        decoded = await asyncio.to_thread(
            fb_auth.verify_id_token, id_token, app=app, check_revoked=True
        )
    except fb_auth.RevokedIdTokenError:
        raise HTTPException(status_code=401, detail="Session revoked. Please sign in again.")
    except fb_auth.ExpiredIdTokenError:
        raise HTTPException(status_code=401, detail="Token expired")
    except fb_auth.InvalidIdTokenError:
        raise HTTPException(status_code=401, detail="Invalid authentication token")
    except Exception as exc:
        logger.error("Firebase token verification error: %s", exc)
        raise HTTPException(status_code=401, detail="Authentication failed")

    if decoded.get("aud") != settings.FIREBASE_PROJECT_ID:
        raise HTTPException(status_code=401, detail="Token project mismatch")
    return decoded


async def log_audit_event(
    actor_uid: str,
    action: str,
    target_type: str,
    target_id: str,
    details: Optional[Dict[str, Any]] = None,
) -> None:
    """Record security/admin audit events."""
    db = get_db()
    await db.audit_logs.insert_one(
        {
            "id": str(uuid.uuid4()),
            "actor_uid": actor_uid,
            "action": action,
            "target_type": target_type,
            "target_id": target_id,
            "details": details or {},
            "created_at": utcnow_iso(),
        }
    )


async def get_current_user(
    credentials_obj: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> Dict[str, Any]:
    """Authenticate request via Firebase ID token and resolve MongoDB user profile."""
    if not credentials_obj or not credentials_obj.credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")

    decoded = await verify_firebase_token(credentials_obj.credentials)
    uid = decoded["uid"]
    email = (decoded.get("email") or "").lower().strip()
    email_verified = bool(decoded.get("email_verified", False))

    db = get_db()
    user = await db.users.find_one(
        {"firebase_uid": uid}, {"_id": 0, "password_hash": 0}
    )

    # Safe account linking for migrated legacy users ONLY when email is verified
    if not user and email and email_verified:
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
            user = await db.users.find_one(
                {"firebase_uid": uid}, {"_id": 0, "password_hash": 0}
            )
            await log_audit_event(uid, "legacy_account_linked", "user", legacy["id"])

    if not user:
        raise HTTPException(
            status_code=401,
            detail="User profile not synced. Complete registration first.",
        )

    if user.get("account_status") == "deleted" or user.get("disabled"):
        raise HTTPException(status_code=403, detail="Account is disabled or deleted")

    user["firebase_uid"] = uid
    user["email_verified"] = email_verified
    user["firebase_claims"] = decoded
    return user


def require_roles(*allowed_roles: str) -> Callable[..., Any]:
    """FastAPI dependency enforcing server-side RBAC."""
    allowed = set(allowed_roles)

    async def _dependency(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
        role = user.get("role", "user")
        if role not in allowed:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user

    return _dependency


get_admin_user = require_roles("admin", "super_admin")
get_staff_user = require_roles("expert", "support", "admin", "super_admin")


async def set_user_role_claim(firebase_uid: str, role: str) -> None:
    """Update Firebase custom claims for RBAC."""
    if role not in VALID_ROLES:
        raise ValueError(f"Invalid role: {role}")
    app = get_firebase_app()
    await asyncio.to_thread(
        fb_auth.set_custom_user_claims, firebase_uid, {"role": role}, app=app
    )


async def generate_verification_link(email: str) -> str:
    """Generate official Firebase email verification action link."""
    app = get_firebase_app()
    action_settings = fb_auth.ActionCodeSettings(
        url=f"{settings.FRONTEND_URL}/auth/action",
        handle_code_in_app=False,
    )
    return await asyncio.to_thread(
        fb_auth.generate_email_verification_link,
        email,
        action_code_settings=action_settings,
        app=app,
    )


async def generate_password_reset_link(email: str) -> str:
    """Generate official Firebase password reset action link."""
    app = get_firebase_app()
    action_settings = fb_auth.ActionCodeSettings(
        url=f"{settings.FRONTEND_URL}/auth/action",
        handle_code_in_app=False,
    )
    return await asyncio.to_thread(
        fb_auth.generate_password_reset_link,
        email,
        action_code_settings=action_settings,
        app=app,
    )


async def revoke_and_disable_firebase_user(firebase_uid: str) -> None:
    """Revoke refresh tokens and disable Firebase user on account deletion."""
    if not is_firebase_configured():
        return
    app = get_firebase_app()
    await asyncio.to_thread(fb_auth.revoke_refresh_tokens, firebase_uid, app=app)
    await asyncio.to_thread(fb_auth.update_user, firebase_uid, disabled=True, app=app)
