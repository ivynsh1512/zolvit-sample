"""MongoDB client management, connection pooling, health checks, and indexes."""
from __future__ import annotations

import logging
from typing import Any, Dict

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING

from config import settings

logger = logging.getLogger("zolvit.db")

_client: AsyncIOMotorClient | None = None
_db: AsyncIOMotorDatabase | None = None


def get_client() -> AsyncIOMotorClient:
    """Return the singleton Motor client configured with connection pooling."""
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(
            settings.MONGO_URL,
            maxPoolSize=settings.MONGO_MAX_POOL_SIZE,
            minPoolSize=settings.MONGO_MIN_POOL_SIZE,
            serverSelectionTimeoutMS=settings.MONGO_SERVER_SELECTION_TIMEOUT_MS,
            connectTimeoutMS=settings.MONGO_CONNECT_TIMEOUT_MS,
            retryWrites=True,
        )
    return _client


def get_db() -> AsyncIOMotorDatabase:
    """Return the configured MongoDB database instance."""
    global _db
    if _db is None:
        _db = get_client()[settings.DB_NAME]
    return _db


async def ping_db() -> Dict[str, Any]:
    """Verify MongoDB connectivity and return basic latency/status."""
    db = get_db()
    await db.command("ping")
    return {"status": "ok", "database": settings.DB_NAME}


async def close_db() -> None:
    """Gracefully close the singleton MongoDB client."""
    global _client, _db
    if _client is not None:
        _client.close()
        _client = None
        _db = None
        logger.info("MongoDB client closed.")


async def ensure_indexes() -> None:
    """Create all required indexes idempotently."""
    db = get_db()

    # Users
    await db.users.create_index([("id", ASCENDING)], unique=True)
    await db.users.create_index([("firebase_uid", ASCENDING)], unique=True, sparse=True)
    await db.users.create_index([("email", ASCENDING)], unique=True)
    await db.users.create_index([("referral_code", ASCENDING)], unique=True, sparse=True)
    await db.users.create_index([("referred_by", ASCENDING)], sparse=True)
    await db.users.create_index([("role", ASCENDING), ("created_at", DESCENDING)])

    # Services
    await db.services.create_index([("slug", ASCENDING)], unique=True)
    await db.services.create_index([("id", ASCENDING)], unique=True)
    await db.services.create_index([("category", ASCENDING), ("featured", DESCENDING)])

    # Orders
    await db.orders.create_index([("id", ASCENDING)], unique=True)
    await db.orders.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    await db.orders.create_index([("status", ASCENDING), ("created_at", DESCENDING)])
    await db.orders.create_index([("payment_status", ASCENDING), ("updated_at", DESCENDING)])
    await db.orders.create_index([("razorpay_order_id", ASCENDING)], sparse=True)
    await db.orders.create_index([("assigned_expert_id", ASCENDING)], sparse=True)

    # Documents metadata (R2)
    await db.documents.create_index([("id", ASCENDING)], unique=True)
    await db.documents.create_index([("object_key", ASCENDING)], unique=True)
    await db.documents.create_index([("order_id", ASCENDING), ("owner_uid", ASCENDING)])

    # Payments & Webhooks
    await db.webhook_events.create_index([("event_id", ASCENDING)], unique=True)
    await db.webhook_events.create_index([("provider", ASCENDING), ("created_at", DESCENDING)])
    await db.payment_logs.create_index([("order_id", ASCENDING), ("created_at", DESCENDING)])

    # Email jobs & tracking
    await db.email_jobs.create_index([("id", ASCENDING)], unique=True)
    await db.email_jobs.create_index([("idempotency_key", ASCENDING)], unique=True)
    await db.email_jobs.create_index([("status", ASCENDING), ("next_retry_at", ASCENDING)])
    await db.email_jobs.create_index([("provider_message_id", ASCENDING)], sparse=True)

    # Notifications
    await db.notifications.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    await db.notifications.create_index([("user_id", ASCENDING), ("read", ASCENDING)])

    # Wallet transactions
    await db.wallet_transactions.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])

    # Chat messages
    await db.chat_messages.create_index([("order_id", ASCENDING), ("created_at", ASCENDING)])

    # Consultations & support
    await db.consultations.create_index([("status", ASCENDING), ("created_at", DESCENDING)])
    await db.support_tickets.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])

    # Audit logs
    await db.audit_logs.create_index([("actor_uid", ASCENDING), ("created_at", DESCENDING)])
    await db.audit_logs.create_index([("action", ASCENDING), ("created_at", DESCENDING)])

    logger.info("MongoDB indexes ensured.")
