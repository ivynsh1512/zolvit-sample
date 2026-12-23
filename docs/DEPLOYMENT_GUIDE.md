# Zolvit Deployment Guide

## Environments
- **Development:** Local Expo + local FastAPI (`ENVIRONMENT=development`)
- **Staging:** `staging` branch -> `zolvit-api-gateway-staging` + staging FastAPI + staging MongoDB
- **Production:** `main` branch -> `zolvit-api-gateway` (`api.wadhwaniassociates.in/*`) + production FastAPI + production MongoDB

## Pre-Release Checklist
1. Set all secrets in `backend/.env` / secret manager (see `backend/.env.example`).
2. Verify `wadhwaniassociates.in` DNS records (SPF, DKIM, DMARC) in Resend.
3. Run `python scripts/migrate_users_to_firebase.py --dry-run` then `--execute`.
4. Bootstrap initial `super_admin` via `POST /api/auth/bootstrap-admin`.
5. Deploy Cloudflare Worker (`npm run deploy:staging`, verify, then `npm run deploy:production`).
6. Verify `/api/health` returns `200 OK` and `database.status == "ok"`.
