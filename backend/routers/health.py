"""Health and readiness probes."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from config import settings
from database import ping_db
from services.cache_service import public_cache

router = APIRouter(tags=["health"])


@router.get("/")
async def root():
    return {
        "message": "Zolvit API",
        "version": "2.0.0",
        "environment": settings.ENVIRONMENT,
    }


@router.get("/health")
async def health():
    try:
        db_status = await ping_db()
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {exc}")
    return {
        "status": "ok",
        "environment": settings.ENVIRONMENT,
        "database": db_status,
        "cache": public_cache.stats(),
    }
