# Zolvit Security Report

## Implemented Controls
- **Authentication:** Firebase ID tokens verified server-side with `check_revoked=True` and `aud == "wadhwani-assosiates"`. Deleted/disabled accounts are rejected (`403`).
- **Authorization & IDOR Prevention:** Every order, document, message, and invoice endpoint checks `order["user_id"] == user["id"]` or `ADMIN_ROLES`. Role assignment is restricted to `super_admin`.
- **Payment Integrity:** Zero mock signature acceptance. Razorpay order amounts are computed server-side from MongoDB service prices. Webhooks verify `X-Razorpay-Signature` against raw bytes and deduplicate via `webhook_events.event_id` unique index.
- **Document Security:** R2 bucket is private; filenames are sanitized against path traversal; file signatures (PDF, JPEG, PNG, WebP) and 5 MB limits are enforced; download URLs expire in 300s and log audit events.
- **Edge & API Hardening:** Strict CORS (`ALLOWED_ORIGINS`), security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `HSTS` in prod), sliding-window rate limiting, and `no-store, private` cache headers on all authenticated routes.
