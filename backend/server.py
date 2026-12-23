"""Zolvit FastAPI application entrypoint."""
from __future__ import annotations

import logging
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import APIRouter, FastAPI
from starlette.middleware.cors import CORSMiddleware

from config import settings
from database import close_db, ensure_indexes, get_db
from middleware import SecurityAndObservabilityMiddleware
from routers import (
    admin,
    auth,
    documents,
    health,
    notifications,
    orders,
    payments,
    public,
    services,
    users,
    webhooks,
)
from seed_data import SEED_SERVICES

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("zolvit.api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    warnings = settings.validate_startup()
    for w in warnings:
        logger.warning("Startup config warning: %s", w)

    await ensure_indexes()
    db = get_db()
    now = datetime.now(timezone.utc).isoformat()
    for s in SEED_SERVICES:
        await db.services.update_one(
            {"slug": s["slug"]},
            {
                "$set": {**s},
                "$setOnInsert": {"id": str(uuid.uuid4()), "created_at": now},
            },
            upsert=True,
        )
    logger.info("Zolvit API startup complete (env=%s).", settings.ENVIRONMENT)
    yield
    await close_db()


app = FastAPI(
    title="Zolvit API",
    version="2.0.0",
    lifespan=lifespan,
    docs_url=None if settings.IS_PRODUCTION else "/docs",
    redoc_url=None if settings.IS_PRODUCTION else "/redoc",
)

app.add_middleware(SecurityAndObservabilityMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
)

api_router = APIRouter(prefix="/api")
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(services.router)
api_router.include_router(orders.router)
api_router.include_router(payments.router)
api_router.include_router(documents.router)
api_router.include_router(notifications.router)
api_router.include_router(webhooks.router)
api_router.include_router(admin.router)
api_router.include_router(public.router)

app.include_router(api_router)
