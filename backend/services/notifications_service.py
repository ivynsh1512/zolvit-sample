"""Push and in-app notification delivery service."""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import httpx

from database import get_db

logger = logging.getLogger("zolvit.notifications")


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


async def send_push_to_user(
    user_id: str, title: str, body: str, data: Optional[Dict[str, Any]] = None
) -> None:
    """Persist in-app notification and deliver via Expo Push API when token exists."""
    db = get_db()
    user = await db.users.find_one(
        {"id": user_id, "account_status": {"$ne": "deleted"}},
        {"_id": 0, "id": 1, "push_token": 1},
    )
    if not user:
        return

    await db.notifications.insert_one(
        {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "title": title,
            "body": body,
            "data": data or {},
            "read": False,
            "created_at": utcnow_iso(),
        }
    )

    push_token = user.get("push_token")
    if not push_token or not push_token.startswith("ExponentPushToken"):
        return

    payload = {
        "to": push_token,
        "title": title,
        "body": body,
        "data": data or {},
        "sound": "default",
        "priority": "high",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://exp.host/--/api/v2/push/send",
                json=payload,
                headers={"Accept": "application/json", "Content-Type": "application/json"},
            )
            if resp.status_code >= 400:
                logger.warning("Expo push failed user=%s status=%s", user_id, resp.status_code)
    except Exception as exc:
        logger.error("Expo push error user=%s err=%s", user_id, exc)
