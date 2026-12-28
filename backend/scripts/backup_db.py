"""Automated database backup script (exports core tables to timestamped .json.gz)."""

import gzip
import json
import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import db  # noqa: E402


TABLES = [
    "users",
    "listings",
    "orders",
    "gear_rentals",
    "gear_bookings",
    "rfqs",
    "chaupal_posts",
    "support_tickets",
]


def run_backup(out_dir: str = "backups") -> str:
    os.makedirs(out_dir, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    out_path = os.path.join(out_dir, f"krishi_backup_{ts}.json.gz")
    conn = db._get_conn()
    snapshot = {"exported_at": ts, "tables": {}}
    for tbl in TABLES:
        try:
            rows = [dict(r) for r in conn.execute(f"SELECT * FROM {tbl}").fetchall()]
            snapshot["tables"][tbl] = rows
        except Exception as exc:
            snapshot["tables"][tbl] = {"error": str(exc)}
    with gzip.open(out_path, "wt", encoding="utf-8") as fh:
        json.dump(snapshot, fh, default=str)
    return out_path


if __name__ == "__main__":
    path = run_backup()
    print(f"Backup written to: {path}")
