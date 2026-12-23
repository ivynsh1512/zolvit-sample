# TaxLegal Pro — PRD

## Vision
Vakilsearch-class mobile-first marketplace for Indian tax & legal services on Expo + FastAPI + MongoDB.

## Versions
- v1.0 — MVP
- v1.1 — Docs, push, mock email, referral
- v1.2 — Experts, leads, invoice, chat, OTP, Vakilsearch polish
- **v1.3 — Real Razorpay + Real Resend + Admin Services CRUD UI**

## v1.3 Highlights
### Real Razorpay
- Backend uses `razorpay.Client` to create real orders (live=true). 
- Hosted checkout page at `GET /api/payments/checkout/{order_id}?t=<jwt>` embeds `checkout.razorpay.com/v1/checkout.js` with order details.
- Frontend `/checkout/[orderId]` opens this URL via `expo-web-browser` (mobile) or `window.open` (web). Polls order status until paid.
- Signatures verified via `rzp_client.utility.verify_payment_signature`. Invalid sigs → 400.
- Public `/api/payments/verify-token` endpoint used by hosted page (signed JWT for auth).
- Test card: `4111 1111 1111 1111` · any CVV · any future expiry.

### Real Resend Email
- `send_email_mock()` now calls `resend.Emails.send` when key is configured.
- Falls back to mock when Resend returns sandbox-mode error (e.g., un-verified recipient).
- Logs to `db.email_logs` with `provider` field ('resend' or 'mock') for audit.
- To enable real emails to ALL recipients: verify a domain at resend.com/domains, then set `RESEND_FROM` to that domain.

### Admin Services CRUD UI
- New `/admin/services` screen: list all 15 catalog services
- "+" button opens modal form to create new service (slug, name, category, prices, inclusions, docs required, icon, featured/popular toggles)
- Edit / Delete inline; delete with confirmation
- Wired to `/api/admin/services` (POST / PATCH / DELETE)

## Stack
- Frontend: Expo Router, RN, TS, lucide, expo-image-picker, expo-document-picker, expo-notifications, expo-clipboard, expo-web-browser
- Backend: FastAPI, Motor, PyJWT, bcrypt, httpx (Expo Push), **razorpay**, **resend**

## Credentials
- Admin: `admin@taxlegal.in` / `admin123`
- Admin referral: `ADMIN001`
- Razorpay test: configured in backend `.env`
- Resend: configured in backend `.env`

## Test status
- Iteration 4: 12/12 pytest passed + frontend E2E verified (real Razorpay modal rendered).

## Deferred (non-blocking)
- Split `server.py` (~1310 lines) into `routers/` modules.
- Verify a Resend custom domain to send to non-owner emails.
- Optional WhatsApp via Twilio.
- `GET /api/admin/email-logs` audit endpoint.
