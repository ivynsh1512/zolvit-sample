# Zolvit Operations Runbook

## Health & Monitoring
- **API Health:** `GET /api/health` (checks MongoDB `ping` and reports cache hits/misses).
- **Edge Health:** `GET /edge-health` on `api.wadhwaniassociates.in`.
- **Correlation:** Every response includes `X-Request-ID` and `X-Response-Time-Ms` (propagated from Cloudflare Worker to FastAPI).
- **Email Queue:** Inspect `GET /api/admin/emails?status=failed` or `retry_pending`; trigger manual retry sweep via `POST /api/admin/emails/retry-due`.
- **Audit Logs:** Query `db.audit_logs` for `admin_bootstrap`, `role_assigned`, `account_deleted`, `document_downloaded`, `order_status_updated`.
