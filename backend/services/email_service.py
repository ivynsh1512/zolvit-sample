"""Centralized Resend email service with durable queue, idempotency, retries, and webhook tracking."""
from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import logging
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import resend

from config import settings
from database import get_db
from services.email_templates import render_email

logger = logging.getLogger("zolvit.email")

MAX_RETRIES = 5


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def utcnow_iso() -> str:
    return utcnow().isoformat()


def _configure_resend() -> bool:
    if not settings.RESEND_API_KEY or settings.RESEND_API_KEY.startswith("re_MOCK"):
        return False
    resend.api_key = settings.RESEND_API_KEY
    return True


async def enqueue_and_send_email(
    template_key: str,
    to_email: str,
    recipient_name: Optional[str],
    business_event_id: str,
    data: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Persist an email job idempotently, then attempt immediate delivery via Resend."""
    db = get_db()
    idempotency_key = f"{template_key}:{business_event_id}:{to_email.lower().strip()}"
    existing = await db.email_jobs.find_one({"idempotency_key": idempotency_key}, {"_id": 0})
    if existing:
        return {"status": existing["status"], "job_id": existing["id"], "deduplicated": True}

    rendered = render_email(template_key, recipient_name, data)
    job_id = str(uuid.uuid4())
    now = utcnow_iso()
    job_doc = {
        "id": job_id,
        "idempotency_key": idempotency_key,
        "template_key": template_key,
        "business_event_id": business_event_id,
        "to": to_email.lower().strip(),
        "from": rendered.sender,
        "subject": rendered.subject,
        "html": rendered.html,
        "text": rendered.text,
        "status": "pending",
        "attempts": 0,
        "max_retries": MAX_RETRIES,
        "provider": "resend",
        "provider_message_id": None,
        "last_error": None,
        "next_retry_at": None,
        "created_at": now,
        "updated_at": now,
    }
    try:
        await db.email_jobs.insert_one(job_doc)
    except Exception:
        # Race condition on unique idempotency_key
        existing = await db.email_jobs.find_one({"idempotency_key": idempotency_key}, {"_id": 0})
        if existing:
            return {"status": existing["status"], "job_id": existing["id"], "deduplicated": True}
        raise

    return await dispatch_email_job(job_id)


async def dispatch_email_job(job_id: str) -> Dict[str, Any]:
    """Attempt sending a queued email job via Resend with exponential backoff on failure."""
    db = get_db()
    job = await db.email_jobs.find_one_and_update(
        {"id": job_id, "status": {"$in": ["pending", "retry_pending"]}},
        {"$set": {"status": "processing", "updated_at": utcnow_iso()}, "$inc": {"attempts": 1}},
        return_document=True,
    )
    if not job:
        current = await db.email_jobs.find_one({"id": job_id}, {"_id": 0})
        return {"status": current["status"] if current else "missing", "job_id": job_id}

    if not _configure_resend():
        err = "RESEND_API_KEY is not configured"
        await db.email_jobs.update_one(
            {"id": job_id},
            {
                "$set": {
                    "status": "failed",
                    "last_error": err,
                    "updated_at": utcnow_iso(),
                }
            },
        )
        logger.warning("Email job %s failed: %s", job_id, err)
        return {"status": "failed", "job_id": job_id, "error": err}

    try:
        params: Dict[str, Any] = {
            "from": job["from"],
            "to": [job["to"]],
            "subject": job["subject"],
            "html": job["html"],
            "text": job["text"],
            "reply_to": settings.RESEND_REPLY_TO,
            "headers": {"X-Entity-Ref-ID": job["idempotency_key"]},
        }
        resp = await asyncio.to_thread(resend.Emails.send, params)
        msg_id = resp.get("id") if isinstance(resp, dict) else getattr(resp, "id", None)
        await db.email_jobs.update_one(
            {"id": job_id},
            {
                "$set": {
                    "status": "accepted",
                    "provider_message_id": msg_id,
                    "last_error": None,
                    "updated_at": utcnow_iso(),
                }
            },
        )
        logger.info("Resend accepted job=%s to=%s id=%s", job_id, job["to"], msg_id)
        return {"status": "accepted", "job_id": job_id, "provider_message_id": msg_id}
    except Exception as exc:
        err = str(exc)
        attempts = int(job.get("attempts", 1))
        if attempts < MAX_RETRIES:
            backoff_seconds = 60 * (2 ** (attempts - 1))
            next_retry = (utcnow() + timedelta(seconds=backoff_seconds)).isoformat()
            new_status = "retry_pending"
        else:
            next_retry = None
            new_status = "failed"
        await db.email_jobs.update_one(
            {"id": job_id},
            {
                "$set": {
                    "status": new_status,
                    "last_error": err,
                    "next_retry_at": next_retry,
                    "updated_at": utcnow_iso(),
                }
            },
        )
        logger.error("Resend send failed job=%s attempt=%s err=%s", job_id, attempts, err)
        return {"status": new_status, "job_id": job_id, "error": err}


async def process_due_email_retries(limit: int = 25) -> int:
    """Retry any retry_pending email jobs whose next_retry_at has passed."""
    db = get_db()
    now = utcnow_iso()
    cursor = db.email_jobs.find(
        {"status": "retry_pending", "next_retry_at": {"$lte": now}},
        {"_id": 0, "id": 1},
    ).limit(limit)
    count = 0
    async for doc in cursor:
        await dispatch_email_job(doc["id"])
        count += 1
    return count


def verify_resend_webhook_signature(
    raw_body: bytes, svix_id: str, svix_timestamp: str, svix_signature: str
) -> bool:
    """Verify Resend (Svix) webhook HMAC-SHA256 signature."""
    secret = settings.RESEND_WEBHOOK_SECRET
    if not secret or not svix_id or not svix_timestamp or not svix_signature:
        return False
    try:
        ts = int(svix_timestamp)
        if abs(int(time.time()) - ts) > 300:
            return False
    except ValueError:
        return False

    secret_body = secret.split("_", 1)[1] if secret.startswith("whsec_") else secret
    try:
        key = base64.b64decode(secret_body)
    except Exception:
        key = secret.encode("utf-8")

    signed_content = f"{svix_id}.{svix_timestamp}.".encode("utf-8") + raw_body
    expected_sig = base64.b64encode(
        hmac.new(key, signed_content, hashlib.sha256).digest()
    ).decode("utf-8")

    for part in svix_signature.split(" "):
        if "," in part:
            _, sig_val = part.split(",", 1)
            if hmac.compare_digest(expected_sig, sig_val):
                return True
    return False


async def handle_resend_webhook_event(event: Dict[str, Any]) -> Dict[str, Any]:
    """Update email_jobs delivery state from verified Resend webhook payload."""
    db = get_db()
    event_type = event.get("type", "")
    data = event.get("data") or {}
    email_id = data.get("email_id")
    if not email_id:
        return {"status": "ignored", "reason": "missing email_id"}

    status_map = {
        "email.sent": "accepted",
        "email.delivered": "delivered",
        "email.delivery_delayed": "retry_pending",
        "email.bounced": "bounced",
        "email.complained": "complained",
    }
    new_status = status_map.get(event_type)
    if not new_status:
        return {"status": "ignored", "event_type": event_type}

    await db.email_jobs.update_one(
        {"provider_message_id": email_id},
        {
            "$set": {
                "status": new_status,
                "webhook_last_event": event_type,
                "updated_at": utcnow_iso(),
            }
        },
    )
    return {"status": "processed", "email_id": email_id, "new_status": new_status}
