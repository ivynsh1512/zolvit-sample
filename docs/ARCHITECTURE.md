# Zolvit Architecture

## System Overview
- **Frontend:** Expo / React Native / TypeScript (`frontend/`) using modular Firebase JS SDK (`frontend/src/firebase/`) for authentication and `api.ts` for authenticated REST calls.
- **Edge Gateway:** Cloudflare Worker `zolvit-api-gateway` (`cloudflare/worker/`) on `api.wadhwaniassociates.in` providing CORS enforcement, security headers, `X-Request-ID` correlation, rate limiting, and public-GET caching (strictly bypassing authenticated and private paths).
- **Backend API:** Python / FastAPI (`backend/`) refactored into `config.py`, `database.py`, `schemas.py`, `middleware.py`, `auth/firebase_auth.py`, `services/`, and `routers/`.
- **Database:** MongoDB with singleton Motor connection pooling, startup index creation (`ensure_indexes`), and aggregation pipelines.
- **Storage:** Cloudflare R2 private bucket (`services/storage_r2.py`) with magic-byte validation and short-lived presigned URLs.
- **Payments:** Razorpay order creation, HMAC-SHA256 signature verification, and raw-body webhook verification (`webhooks/razorpay`).
- **Email:** Resend API (`services/email_service.py`) with durable `email_jobs` queue, exponential backoff, 25 personalized templates, and Svix webhook tracking (`webhooks/resend`).
