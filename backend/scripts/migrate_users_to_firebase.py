"""Safe, reversible migration of legacy MongoDB users to Firebase Authentication.

Usage:
  python scripts/migrate_users_to_firebase.py --dry-run
  python scripts/migrate_users_to_firebase.py --execute --backup-dir ./backups
  python scripts/migrate_users_to_firebase.py --rollback ./backups/users_backup_<ts>.json
"""
from __future__ import annotations

import argparse
import asyncio
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from firebase_admin import auth as fb_auth
from auth.firebase_auth import get_firebase_app
from database import close_db, get_db


async def run_migration(dry_run: bool, backup_dir: Path) -> None:
    db = get_db()
    fb_app = get_firebase_app()
    backup_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")

    users = await db.users.find(
        {"account_status": {"$ne": "deleted"}}, {"_id": 0}
    ).to_list(10000)

    backup_file = backup_dir / f"users_backup_{ts}.json"
    backup_file.write_text(json.dumps(users, indent=2), encoding="utf-8")
    print(f"Backed up {len(users)} user records to {backup_file}")

    migrated = 0
    already_linked = 0
    skipped = 0

    for u in users:
        if u.get("firebase_uid"):
            already_linked += 1
            continue
        email = (u.get("email") or "").lower().strip()
        if not email or email.endswith("@phone.taxlegal.in"):
            skipped += 1
            continue

        if dry_run:
            print(f"[DRY-RUN] Would migrate/link user id={u['id']} email={email}")
            migrated += 1
            continue

        try:
            fb_user = fb_auth.get_user_by_email(email, app=fb_app)
        except fb_auth.UserNotFoundError:
            fb_user = fb_auth.create_user(
                email=email,
                display_name=u.get("name", ""),
                email_verified=False,
                app=fb_app,
            )

        await db.users.update_one(
            {"id": u["id"], "firebase_uid": {"$in": [None, ""]}},
            {
                "$set": {
                    "firebase_uid": fb_user.uid,
                    "migrated_at": datetime.now(timezone.utc).isoformat(),
                }
            },
        )
        if u.get("role") in ("admin", "super_admin"):
            fb_auth.set_custom_user_claims(fb_user.uid, {"role": u["role"]}, app=fb_app)
        migrated += 1

    print(
        f"Migration summary: total={len(users)}, already_linked={already_linked}, "
        f"migrated={migrated}, skipped={skipped}, dry_run={dry_run}"
    )
    await close_db()


async def run_rollback(backup_file: Path) -> None:
    db = get_db()
    records = json.loads(backup_file.read_text(encoding="utf-8"))
    for rec in records:
        await db.users.replace_one({"id": rec["id"]}, rec, upsert=True)
    print(f"Rolled back {len(records)} user records from {backup_file}")
    await close_db()


def main() -> None:
    parser = argparse.ArgumentParser(description="Migrate Zolvit users to Firebase Auth")
    parser.add_argument("--dry-run", action="store_true", default=False)
    parser.add_argument("--execute", action="store_true", default=False)
    parser.add_argument("--backup-dir", type=Path, default=Path("./backups"))
    parser.add_argument("--rollback", type=Path, default=None)
    args = parser.parse_args()

    if args.rollback:
        asyncio.run(run_rollback(args.rollback))
    else:
        asyncio.run(run_migration(dry_run=not args.execute, backup_dir=args.backup_dir))


if __name__ == "__main__":
    main()
