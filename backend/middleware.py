"""Security headers, request ID correlation, sliding-window rate limiting, and safe logging."""
from __future__ import annotations

import time
import uuid
from collections import defaultdict, deque
from typing import Deque, Dict, Tuple

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from config import settings


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)

    def allow(self, key: str, limit: int | None = None) -> Tuple[bool, int]:
        now = time.monotonic()
        cap = limit or self.max_requests
        q = self._buckets[key]
        cutoff = now - self.window_seconds
        while q and q[0] < cutoff:
            q.popleft()
        if len(q) >= cap:
            return False, 0
        q.append(now)
        return True, cap - len(q)


rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.RATE_LIMIT_REQUESTS,
    window_seconds=settings.RATE_LIMIT_WINDOW_SECONDS,
)


class SecurityAndObservabilityMiddleware(BaseHTTPMiddleware):
    """Attach request IDs, security headers, cache-control defaults, and rate limiting."""

    PUBLIC_CACHEABLE_PREFIXES = (
        "/api/services",
        "/api/packages",
        "/api/testimonials",
        "/api/knowledge",
        "/api/experts",
    )

    async def dispatch(self, request: Request, call_next) -> Response:
        req_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        start = time.perf_counter()

        # Client IP (prefer Cloudflare header when behind Cloudflare Worker)
        client_ip = (
            request.headers.get("CF-Connecting-IP")
            or (request.client.host if request.client else "unknown")
        )

        # Stricter rate limit on auth/payment/webhook endpoints
        path = request.url.path
        limit = settings.RATE_LIMIT_REQUESTS
        if path.startswith("/api/auth/") or path.startswith("/api/payments/"):
            limit = min(limit, 30)

        allowed, remaining = rate_limiter.allow(f"{client_ip}:{path.split('/')[2] if len(path.split('/')) > 2 else 'root'}", limit=limit)
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please try again shortly."},
                headers={"X-Request-ID": req_id, "Retry-After": str(settings.RATE_LIMIT_WINDOW_SECONDS)},
            )

        response = await call_next(request)
        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)

        response.headers["X-Request-ID"] = req_id
        response.headers["X-Response-Time-Ms"] = str(elapsed_ms)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if settings.IS_PRODUCTION:
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"

        if "Cache-Control" not in response.headers:
            if request.method == "GET" and any(path.startswith(p) for p in self.PUBLIC_CACHEABLE_PREFIXES):
                response.headers["Cache-Control"] = "public, max-age=300, stale-while-revalidate=60"
            else:
                response.headers["Cache-Control"] = "no-store, private"

        return response
