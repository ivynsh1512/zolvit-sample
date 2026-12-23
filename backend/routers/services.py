"""Public service catalogue endpoints with caching and pagination."""
from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, HTTPException, Query

from database import get_db
from services.cache_service import public_cache

router = APIRouter(prefix="/services", tags=["services"])


@router.get("")
async def list_services(
    category: Optional[str] = None,
    featured: Optional[bool] = None,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    cache_key = f"services:list:{category}:{featured}:{limit}:{offset}"
    cached = public_cache.get(cache_key)
    if cached is not None:
        return cached

    db = get_db()
    q: dict = {}
    if category:
        q["category"] = category
    if featured is not None:
        q["featured"] = featured

    items = await db.services.find(q, {"_id": 0}).skip(offset).limit(limit).to_list(limit)
    public_cache.set(cache_key, items, ttl_seconds=300)
    return items


@router.get("/categories")
async def list_categories():
    """Aggregate service categories in a single DB query (no N+1)."""
    cache_key = "services:categories"
    cached = public_cache.get(cache_key)
    if cached is not None:
        return cached

    db = get_db()
    pipeline = [
        {"$group": {"_id": "$category", "count": {"$sum": 1}}},
        {"$sort": {"_id": 1}},
    ]
    rows = await db.services.aggregate(pipeline).to_list(50)
    result = [{"name": r["_id"], "count": r["count"]} for r in rows if r.get("_id")]
    public_cache.set(cache_key, result, ttl_seconds=300)
    return result


@router.get("/{slug}")
async def get_service(slug: str):
    cache_key = f"services:slug:{slug}"
    cached = public_cache.get(cache_key)
    if cached is not None:
        return cached

    db = get_db()
    svc = await db.services.find_one({"slug": slug}, {"_id": 0})
    if not svc:
        raise HTTPException(status_code=404, detail="Service not found")
    public_cache.set(cache_key, svc, ttl_seconds=300)
    return svc
