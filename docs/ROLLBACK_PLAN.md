# Zolvit Rollback Plan

## Application Rollback
1. **Cloudflare Worker:** `wrangler rollback --env production` to revert edge gateway to previous deployment.
2. **Backend API:** Redeploy previous container/commit tag; `ensure_indexes()` is additive and backwards-compatible.
3. **Database User Migration:** Run `python scripts/migrate_users_to_firebase.py --rollback ./backups/users_backup_<timestamp>.json`.
4. **DNS / Email:** Never delete existing MX records; revert only TXT/CNAME records if needed.
