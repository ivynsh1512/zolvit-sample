# Database & User Migration Guide

## MongoDB Optimization
- Singleton `AsyncIOMotorClient` with `maxPoolSize=50`, `minPoolSize=5`, `retryWrites=True` in `backend/database.py`.
- All indexes are created idempotently on startup via `ensure_indexes()`.

## Legacy User Migration to Firebase
Script: `backend/scripts/migrate_users_to_firebase.py`
1. Dry run & backup:
   `python scripts/migrate_users_to_firebase.py --dry-run --backup-dir ./backups`
2. Execute migration:
   `python scripts/migrate_users_to_firebase.py --execute --backup-dir ./backups`
3. Rollback if needed:
   `python scripts/migrate_users_to_firebase.py --rollback ./backups/users_backup_<timestamp>.json`
