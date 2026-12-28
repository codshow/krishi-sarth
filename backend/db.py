import hashlib
import hmac
import os
import random
import re
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any, Callable, Optional

_DB_PATH = os.getenv("KRISHI_DB_PATH", os.path.join(os.path.dirname(__file__), "krishi_sarthi.db"))
_LOCK = threading.RLock()
_CONN: Optional[Any] = None

_SERIAL_TABLES = {
    "listings",
    "cart_items",
    "subscriptions",
    "rfqs",
    "rfq_bids",
    "gear_rentals",
    "gear_bookings",
    "chaupal_posts",
    "chaupal_replies",
    "iot_telemetry",
}


def get_database_url() -> str:
    url = (os.getenv("DATABASE_URL") or "").strip()
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://") :]
    return url


def is_postgres_mode() -> bool:
    return bool(get_database_url())


def _qmarks_to_pct_s(sql: str) -> str:
    """Replace SQLite '?' placeholders with '%s' outside single-quoted string literals."""
    out = []
    in_quote = False
    i = 0
    n = len(sql)
    while i < n:
        ch = sql[i]
        if ch == "'":
            out.append(ch)
            if in_quote and i + 1 < n and sql[i + 1] == "'":
                out.append("'")
                i += 2
                continue
            in_quote = not in_quote
        elif ch == "?" and not in_quote:
            out.append("%s")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def _translate_sql_for_pg(sql: str) -> tuple[str, bool]:
    """Translate SQLite-flavored SQL into PostgreSQL-compatible SQL. Returns (pg_sql, expects_returning_id)."""
    s = sql.strip()
    pragma_match = re.match(r"^PRAGMA\s+table_info\(\s*([A-Za-z0-9_]+)\s*\)\s*;?$", s, re.IGNORECASE)
    if pragma_match:
        tbl = pragma_match.group(1).lower()
        return (
            f"SELECT column_name AS name FROM information_schema.columns "
            f"WHERE table_schema = 'public' AND table_name = '{tbl}'",
            False,
        )

    s = re.sub(r"\bINTEGER\s+PRIMARY\s+KEY\s+AUTOINCREMENT\b", "SERIAL PRIMARY KEY", s, flags=re.IGNORECASE)
    s = re.sub(r"\bMAX\(\s*0\s*,", "GREATEST(0,", s, flags=re.IGNORECASE)
    s = re.sub(
        r"\bround\(\s*quantity_kg\s*([+-])\s*\?\s*,\s*2\s*\)",
        r"ROUND((quantity_kg \1 %s)::numeric, 2)",
        s,
        flags=re.IGNORECASE,
    )
    s = _qmarks_to_pct_s(s)

    expects_id = False
    ins_match = re.match(r"^\s*INSERT\s+INTO\s+([A-Za-z0-9_]+)\b", s, re.IGNORECASE)
    if ins_match and "RETURNING" not in s.upper():
        tbl_name = ins_match.group(1).lower()
        if tbl_name in _SERIAL_TABLES and not re.search(r"\(\s*id\s*,", s, re.IGNORECASE):
            s = s.rstrip(";") + " RETURNING id"
            expects_id = True
    return s, expects_id


class _DualRow(dict):
    """Dict row that also supports integer indexing (row[0]) like sqlite3.Row."""

    def __init__(self, mapping):
        super().__init__(mapping)
        self._values = list(mapping.values())

    def __getitem__(self, key):
        if isinstance(key, int):
            return self._values[key]
        return super().__getitem__(key)


class _PgCursorWrapper:
    def __init__(self, cur, lastrowid: Optional[int] = None):
        self._cur = cur
        self.lastrowid = lastrowid
        self.rowcount = cur.rowcount

    def fetchone(self):
        row = self._cur.fetchone()
        return _DualRow(row) if row is not None else None

    def fetchall(self):
        return [_DualRow(r) for r in self._cur.fetchall()]


class _PgConnWrapper:
    """Thin sqlite3.Connection-compatible wrapper around a psycopg2 connection."""

    def __init__(self, dsn: str):
        self._dsn = dsn
        self._conn = self._connect()

    def _connect(self):
        import psycopg2
        import psycopg2.extras

        return psycopg2.connect(self._dsn, cursor_factory=psycopg2.extras.RealDictCursor)

    def _ensure_alive(self):
        if self._conn is None or self._conn.closed != 0:
            self._conn = self._connect()
            return
        try:
            with self._conn.cursor() as cur:
                cur.execute("SELECT 1")
        except Exception:
            try:
                self._conn.close()
            except Exception:
                pass
            self._conn = self._connect()

    def __enter__(self):
        self._ensure_alive()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        if exc_type is not None:
            try:
                self._conn.rollback()
            except Exception:
                pass
        else:
            self._conn.commit()
        return False

    def execute(self, sql: str, params: tuple = ()):
        if re.match(r"^\s*PRAGMA\s+journal_mode", sql, re.IGNORECASE):
            return self
        pg_sql, expects_id = _translate_sql_for_pg(sql)
        self._ensure_alive()
        cur = self._conn.cursor()
        cur.execute(pg_sql, params or None)
        lastrowid = None
        if expects_id:
            row = cur.fetchone()
            if row is not None:
                lastrowid = row["id"]
        return _PgCursorWrapper(cur, lastrowid=lastrowid)

    def executemany(self, sql: str, seq_of_params):
        rows = list(seq_of_params)
        if not rows:
            return self
        pg_sql, _ = _translate_sql_for_pg(sql)
        pg_sql = re.sub(r"\s+RETURNING\s+id\s*$", "", pg_sql, flags=re.IGNORECASE)
        self._ensure_alive()
        import psycopg2.extras

        cur = self._conn.cursor()
        if "VALUES" in pg_sql.upper() and "%s" in pg_sql:
            # Fast batch insert via execute_values when SQL uses standard VALUES (%s, ...)
            m = re.match(r"^(.*\bVALUES\s*)\(([^)]+)\)(.*)$", pg_sql, flags=re.IGNORECASE | re.DOTALL)
            if m:
                prefix, placeholders, suffix = m.group(1), m.group(2), m.group(3)
                if all(p.strip() == "%s" for p in placeholders.split(",")):
                    psycopg2.extras.execute_values(cur, f"{prefix}%s{suffix}", rows, page_size=500)
                    return _PgCursorWrapper(cur)
        psycopg2.extras.execute_batch(cur, pg_sql, rows, page_size=250)
        return _PgCursorWrapper(cur)

    def commit(self):
        if self._conn and self._conn.closed == 0:
            self._conn.commit()


def _get_conn() -> Any:
    global _CONN
    if _CONN is None:
        dsn = get_database_url()
        if dsn:
            _CONN = _PgConnWrapper(dsn)
        else:
            _CONN = sqlite3.connect(_DB_PATH, check_same_thread=False)
            _CONN.row_factory = sqlite3.Row
            _CONN.execute("PRAGMA journal_mode=WAL;")
    return _CONN


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, definition: str) -> None:
    cols = {r["name"] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def _next_order_num(conn: sqlite3.Connection) -> int:
    max_num_row = conn.execute(
        "SELECT COALESCE(MAX(CAST(REPLACE(order_id, 'KS-ORD-', '') AS INTEGER)), 1000) "
        "FROM orders WHERE order_id LIKE 'KS-ORD-%'"
    ).fetchone()
    return max(1001, int(max_num_row[0] or 1000) + 1)


def init_db(seed_listings: list) -> None:
    """Create SQLite tables and seed initial listings if the table is empty."""
    with _LOCK:
        conn = _get_conn()
        with conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS listings (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    farmer TEXT NOT NULL,
                    crop TEXT NOT NULL,
                    price_per_kg REAL NOT NULL,
                    quantity_kg REAL NOT NULL,
                    location TEXT NOT NULL,
                    distance_km REAL NOT NULL DEFAULT 10.0,
                    organic INTEGER NOT NULL DEFAULT 1,
                    image_url TEXT DEFAULT ''
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS orders (
                    order_id TEXT PRIMARY KEY,
                    listing_id INTEGER NOT NULL,
                    ordered_at TEXT NOT NULL,
                    txn_ref TEXT NOT NULL,
                    crop TEXT NOT NULL,
                    image_url TEXT DEFAULT '',
                    farmer TEXT NOT NULL,
                    farm_location TEXT NOT NULL,
                    buyer_name TEXT NOT NULL,
                    buyer_email TEXT DEFAULT '',
                    buyer_phone TEXT NOT NULL,
                    buyer_address TEXT NOT NULL,
                    delivery_address TEXT NOT NULL,
                    quantity_kg REAL NOT NULL,
                    price_per_kg REAL NOT NULL,
                    crop_total REAL NOT NULL,
                    crop_subtotal REAL NOT NULL,
                    delivery_mode TEXT NOT NULL,
                    logistics_partner TEXT NOT NULL,
                    tracking_id TEXT NOT NULL,
                    delivery_fee REAL NOT NULL,
                    grand_total REAL NOT NULL,
                    customer_savings REAL NOT NULL,
                    payment_method TEXT NOT NULL,
                    payment_detail TEXT DEFAULT '',
                    payment_status TEXT NOT NULL,
                    order_status TEXT NOT NULL,
                    email_sent INTEGER NOT NULL DEFAULT 0
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    email TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    phone TEXT DEFAULT '',
                    role TEXT NOT NULL DEFAULT 'customer',
                    password_hash TEXT DEFAULT '',
                    provider TEXT DEFAULT 'password',
                    farm_location TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS support_tickets (
                    ticket_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    contact TEXT NOT NULL,
                    category TEXT NOT NULL,
                    subject TEXT DEFAULT '',
                    description TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            # Idempotent schema extensions for V4.0 features
            _ensure_column(conn, "listings", "owner_email", "TEXT DEFAULT ''")
            _ensure_column(conn, "listings", "paused", "INTEGER NOT NULL DEFAULT 0")
            _ensure_column(conn, "listings", "harvested_at", "TEXT DEFAULT 'Harvested Today • 5:30 AM'")
            _ensure_column(conn, "listings", "bio_inputs", "TEXT DEFAULT 'Vermicompost + Jeevamrit + Neem Cake'")
            _ensure_column(conn, "listings", "rating_avg", "REAL NOT NULL DEFAULT 4.8")
            _ensure_column(conn, "listings", "rating_count", "INTEGER NOT NULL DEFAULT 12")

            _ensure_column(conn, "orders", "delivery_slot", "TEXT DEFAULT 'Dawn Harvest (6 AM - 9 AM)'")
            _ensure_column(conn, "orders", "delivery_otp", "TEXT DEFAULT ''")
            _ensure_column(conn, "orders", "escrow_status", "TEXT DEFAULT 'HELD'")
            _ensure_column(conn, "orders", "tracking_stage", "TEXT DEFAULT 'confirmed'")
            _ensure_column(conn, "orders", "food_miles_saved_km", "REAL NOT NULL DEFAULT 18.0")
            _ensure_column(conn, "orders", "harit_credits_used", "REAL NOT NULL DEFAULT 0.0")
            _ensure_column(conn, "orders", "harit_credits_earned", "REAL NOT NULL DEFAULT 5.0")
            _ensure_column(conn, "orders", "crate_return", "INTEGER NOT NULL DEFAULT 0")
            _ensure_column(conn, "orders", "razorpay_order_id", "TEXT DEFAULT ''")
            _ensure_column(conn, "orders", "razorpay_payment_id", "TEXT DEFAULT ''")
            _ensure_column(conn, "orders", "courier_order_id", "TEXT DEFAULT ''")
            _ensure_column(conn, "orders", "shipment_id", "TEXT DEFAULT ''")
            _ensure_column(conn, "orders", "tracking_url", "TEXT DEFAULT ''")
            _ensure_column(conn, "orders", "driver_name", "TEXT DEFAULT ''")
            _ensure_column(conn, "orders", "driver_phone", "TEXT DEFAULT ''")
            _ensure_column(conn, "orders", "logistics_provider", "TEXT DEFAULT 'local_fallback'")
            missing_otp_rows = conn.execute(
                "SELECT order_id FROM orders WHERE COALESCE(delivery_otp, '') = ''"
            ).fetchall()
            for r in missing_otp_rows:
                conn.execute(
                    "UPDATE orders SET delivery_otp = ? WHERE order_id = ?",
                    (f"{random.randint(1000, 9999)}", r["order_id"]),
                )

            _ensure_column(conn, "users", "kyc_status", "TEXT DEFAULT 'unverified'")
            _ensure_column(conn, "users", "organic_cert_id", "TEXT DEFAULT ''")
            _ensure_column(conn, "users", "fpo_name", "TEXT DEFAULT ''")
            _ensure_column(conn, "users", "upi_payout_id", "TEXT DEFAULT ''")
            _ensure_column(conn, "users", "harit_credits", "REAL NOT NULL DEFAULT 25.0")
            _ensure_column(conn, "users", "referral_code", "TEXT DEFAULT ''")
            _ensure_column(conn, "users", "referred_by", "TEXT DEFAULT ''")
            _ensure_column(conn, "users", "referral_count", "INTEGER NOT NULL DEFAULT 0")

            missing_ref_rows = conn.execute(
                "SELECT email, name FROM users WHERE COALESCE(referral_code, '') = ''"
            ).fetchall()
            for r in missing_ref_rows:
                conn.execute(
                    "UPDATE users SET referral_code = ? WHERE email = ?",
                    (_make_referral_code(r["email"], r["name"]), r["email"]),
                )

            _ensure_column(conn, "support_tickets", "status", "TEXT NOT NULL DEFAULT 'Open'")
            _ensure_column(conn, "support_tickets", "admin_note", "TEXT DEFAULT ''")
            _ensure_column(conn, "support_tickets", "updated_at", "TEXT DEFAULT ''")

            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS cart_items (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_email TEXT NOT NULL,
                    listing_id INTEGER NOT NULL,
                    quantity_kg REAL NOT NULL,
                    created_at TEXT NOT NULL,
                    UNIQUE(user_email, listing_id)
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS order_items (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    order_id TEXT NOT NULL,
                    listing_id INTEGER NOT NULL,
                    crop TEXT NOT NULL,
                    farmer TEXT NOT NULL,
                    farm_location TEXT NOT NULL,
                    price_per_kg REAL NOT NULL,
                    quantity_kg REAL NOT NULL,
                    subtotal REAL NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS reviews (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    order_id TEXT NOT NULL,
                    listing_id INTEGER NOT NULL,
                    user_email TEXT NOT NULL,
                    user_name TEXT NOT NULL,
                    rating INTEGER NOT NULL,
                    comment TEXT DEFAULT '',
                    created_at TEXT NOT NULL,
                    UNIQUE(order_id, listing_id, user_email)
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS wishlists (
                    user_email TEXT NOT NULL,
                    listing_id INTEGER NOT NULL,
                    target_price_kg REAL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    PRIMARY KEY (user_email, listing_id)
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS subscriptions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_email TEXT NOT NULL,
                    title TEXT NOT NULL,
                    items_json TEXT NOT NULL,
                    frequency TEXT NOT NULL DEFAULT 'weekly',
                    delivery_slot TEXT NOT NULL DEFAULT 'Dawn Harvest (6 AM - 9 AM)',
                    total_per_cycle REAL NOT NULL DEFAULT 0,
                    status TEXT NOT NULL DEFAULT 'active',
                    next_delivery_date TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS rfqs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    buyer_email TEXT NOT NULL,
                    buyer_name TEXT NOT NULL,
                    crop TEXT NOT NULL,
                    quantity_kg REAL NOT NULL,
                    frequency TEXT NOT NULL DEFAULT 'weekly',
                    delivery_city TEXT NOT NULL,
                    max_price_per_kg REAL NOT NULL DEFAULT 0,
                    notes TEXT DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'open',
                    accepted_bid_id INTEGER,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS rfq_bids (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    rfq_id INTEGER NOT NULL,
                    farmer_email TEXT NOT NULL,
                    farmer_name TEXT NOT NULL,
                    price_per_kg REAL NOT NULL,
                    delivery_days INTEGER NOT NULL DEFAULT 2,
                    note TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS gear_rentals (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    owner_email TEXT NOT NULL DEFAULT '',
                    owner_name TEXT NOT NULL,
                    title TEXT NOT NULL,
                    category TEXT NOT NULL,
                    location TEXT NOT NULL,
                    rate_per_day REAL NOT NULL,
                    available INTEGER NOT NULL DEFAULT 1,
                    specs TEXT DEFAULT '',
                    image_url TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                )
                """
            )
            _ensure_column(conn, "gear_rentals", "image_url", "TEXT DEFAULT ''")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS otp_codes (
                    email TEXT PRIMARY KEY,
                    otp TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'customer',
                    name TEXT DEFAULT '',
                    attempts INTEGER NOT NULL DEFAULT 0,
                    expires_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS gear_bookings (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    gear_id INTEGER NOT NULL,
                    renter_email TEXT NOT NULL,
                    renter_name TEXT NOT NULL,
                    start_date TEXT NOT NULL,
                    days INTEGER NOT NULL DEFAULT 1,
                    total_cost REAL NOT NULL,
                    status TEXT NOT NULL DEFAULT 'confirmed',
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS chaupal_posts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    author_email TEXT NOT NULL,
                    author_name TEXT NOT NULL,
                    author_role TEXT NOT NULL DEFAULT 'farmer',
                    language TEXT NOT NULL DEFAULT 'hi',
                    title TEXT NOT NULL,
                    content TEXT NOT NULL,
                    audio_hint TEXT DEFAULT '',
                    likes INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS chaupal_replies (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    post_id INTEGER NOT NULL,
                    author_email TEXT NOT NULL,
                    author_name TEXT NOT NULL,
                    author_role TEXT NOT NULL DEFAULT 'farmer',
                    language TEXT NOT NULL DEFAULT 'hi',
                    content TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS iot_telemetry (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    farmer_email TEXT NOT NULL,
                    plot_name TEXT NOT NULL DEFAULT 'Plot A - Organic Vegetable Block',
                    soil_moisture_pct REAL NOT NULL,
                    soil_ph REAL NOT NULL,
                    temp_c REAL NOT NULL,
                    humidity_pct REAL NOT NULL,
                    drip_valve_on INTEGER NOT NULL DEFAULT 0,
                    recorded_at TEXT NOT NULL
                )
                """
            )
            if seed_listings:
                existing_ids = {r["id"] for r in conn.execute("SELECT id FROM listings").fetchall()}
                missing_seeds = [item for item in seed_listings if item["id"] not in existing_ids]
                if missing_seeds:
                    conn.executemany(
                        """
                        INSERT INTO listings (id, farmer, crop, price_per_kg, quantity_kg, location, distance_km, organic, image_url, bio_inputs, harvested_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        [
                            (
                                item["id"],
                                item["farmer"],
                                item["crop"],
                                float(item["price_per_kg"]),
                                float(item["quantity_kg"]),
                                item["location"],
                                float(item.get("distance_km", 10.0)),
                                1 if item.get("organic", True) else 0,
                                item.get("image_url", ""),
                                item.get("bio_inputs", "Vermicompost + Jeevamrit + Neem Cake"),
                                item.get("harvested_at", "Harvested Today • Morning Lot"),
                            )
                            for item in missing_seeds
                        ],
                    )
                if is_postgres_mode():
                    conn.execute(
                        "SELECT setval(pg_get_serial_sequence('listings', 'id'), COALESCE((SELECT MAX(id) FROM listings), 1))"
                    )
                seed_img_map = {item["id"]: item.get("image_url", "") for item in seed_listings if item.get("image_url")}
                bad_urls = (
                    "https://images.unsplash.com/photo-1587049352846-4a222e784d38?auto=format&fit=crop&w=800&q=80",
                    "https://images.unsplash.com/photo-1596097635121-14b63b7a0c19?auto=format&fit=crop&w=800&q=80",
                    "https://images.unsplash.com/photo-1582515073490-39981397c445?auto=format&fit=crop&w=800&q=80",
                    "https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80",
                    "https://images.unsplash.com/photo-1615485500704-8e990f9900f7?auto=format&fit=crop&w=800&q=80",
                    "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=800&q=80",
                    "https://images.unsplash.com/photo-1515543904379-3d757afe72e4?auto=format&fit=crop&w=800&q=80",
                    "https://imgs.search.brave.com/3pIvBGxEsmF0aenB1P_Ch0feSkJwC8kUxvQ-3XA3t1E/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9iaW9l/bmdpbmVlci5vcmcv/d3AtY29udGVudC91/cGxvYWRzLzIwMjYv/MDgvUHVzYS1NdXN0/YXJkLTM3LVRhcmdl/dHMtQm9sZC1TZWVk/cy1hbmQtVGltZWx5/LUlycmlnYXRlZC1T/b3dpbmcucG5n",
                )
                bad_rows = conn.execute(
                    f"SELECT id FROM listings WHERE image_url IN ({','.join('?' * len(bad_urls))})",
                    bad_urls,
                ).fetchall()
                for br in bad_rows:
                    new_u = seed_img_map.get(br["id"])
                    if new_u:
                        conn.execute("UPDATE listings SET image_url = ? WHERE id = ?", (new_u, br["id"]))


def save_otp(email: str, otp: str, role: str, name: str, expires_at: str) -> None:
    em = (email or "").strip().lower()
    with _LOCK:
        conn = _get_conn()
        with conn:
            conn.execute(
                """
                INSERT INTO otp_codes (email, otp, role, name, attempts, expires_at)
                VALUES (?, ?, ?, ?, 0, ?)
                ON CONFLICT(email) DO UPDATE SET
                    otp = excluded.otp,
                    role = excluded.role,
                    name = excluded.name,
                    attempts = 0,
                    expires_at = excluded.expires_at
                """,
                (em, otp, role, name, expires_at),
            )


def get_otp(email: str) -> Optional[dict]:
    em = (email or "").strip().lower()
    with _LOCK:
        conn = _get_conn()
        row = conn.execute("SELECT * FROM otp_codes WHERE email = ?", (em,)).fetchone()
        return dict(row) if row else None


def increment_otp_attempts(email: str) -> int:
    em = (email or "").strip().lower()
    with _LOCK:
        conn = _get_conn()
        with conn:
            conn.execute("UPDATE otp_codes SET attempts = attempts + 1 WHERE email = ?", (em,))
            row = conn.execute("SELECT attempts FROM otp_codes WHERE email = ?", (em,)).fetchone()
            return int(row["attempts"]) if row else 0


def delete_otp(email: str) -> None:
    em = (email or "").strip().lower()
    with _LOCK:
        conn = _get_conn()
        with conn:
            conn.execute("DELETE FROM otp_codes WHERE email = ?", (em,))


def _row_to_listing(row: Any) -> dict:
    d = dict(row)
    d["organic"] = bool(d["organic"])
    d["paused"] = bool(d.get("paused", 0))
    return d


def get_listings(organic_only: bool = False, include_paused: bool = False) -> list:
    with _LOCK:
        conn = _get_conn()
        clauses = []
        if organic_only:
            clauses.append("organic = 1")
        if not include_paused:
            clauses.append("COALESCE(paused, 0) = 0")
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = (
            f"SELECT * FROM listings {where_sql} "
            "ORDER BY CASE WHEN COALESCE(owner_email, '') != '' THEN 0 ELSE 1 END, "
            "CASE WHEN COALESCE(owner_email, '') != '' THEN -id ELSE id END ASC"
        )
        return [_row_to_listing(r) for r in conn.execute(sql).fetchall()]


def insert_listing(item: dict) -> dict:
    with _LOCK:
        conn = _get_conn()
        with conn:
            cur = conn.execute(
                """
                INSERT INTO listings (farmer, crop, price_per_kg, quantity_kg, location, distance_km, organic, image_url, owner_email, bio_inputs, harvested_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    item["farmer"],
                    item["crop"],
                    float(item["price_per_kg"]),
                    float(item["quantity_kg"]),
                    item["location"],
                    float(item.get("distance_km", 10.0)),
                    1 if item.get("organic", True) else 0,
                    item.get("image_url", ""),
                    (item.get("owner_email") or "").strip().lower(),
                    item.get("bio_inputs", "Vermicompost + Jeevamrit + Neem Cake"),
                    item.get("harvested_at", "Harvested Today • Fresh Lot"),
                ),
            )
            row = conn.execute("SELECT * FROM listings WHERE id = ?", (cur.lastrowid,)).fetchone()
            return _row_to_listing(row)


def decrement_stock_and_insert_order(
    listing_id: int, qty: float, build_order_fn: Callable[[dict, int], dict]
) -> tuple[dict, float]:
    with _LOCK:
        conn = _get_conn()
        with conn:
            row = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
            if not row:
                raise LookupError("Listing not found")
            if int(row["paused"] or 0) == 1:
                raise ValueError("This harvest listing is currently paused by the farmer.")
            avail = float(row["quantity_kg"])
            if qty <= 0 or qty > avail:
                raise ValueError(f"Quantity must be between 1 and {avail} kg")

            cur = conn.execute(
                "UPDATE listings SET quantity_kg = round(quantity_kg - ?, 2) WHERE id = ? AND quantity_kg >= ?",
                (qty, listing_id, qty),
            )
            if cur.rowcount != 1:
                raise ValueError("Insufficient stock available")

            remaining_kg = round(avail - qty, 2)
            next_num = _next_order_num(conn)
            new_order = build_order_fn(_row_to_listing(row), next_num)

            conn.execute(
                """
                INSERT INTO orders (
                    order_id, listing_id, ordered_at, txn_ref, crop, image_url, farmer, farm_location,
                    buyer_name, buyer_email, buyer_phone, buyer_address, delivery_address,
                    quantity_kg, price_per_kg, crop_total, crop_subtotal, delivery_mode,
                    logistics_partner, tracking_id, delivery_fee, grand_total, customer_savings,
                    payment_method, payment_detail, payment_status, order_status, email_sent,
                    delivery_slot, delivery_otp, escrow_status, tracking_stage, food_miles_saved_km,
                    harit_credits_used, harit_credits_earned, crate_return, razorpay_order_id, razorpay_payment_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_order["order_id"],
                    listing_id,
                    new_order["ordered_at"],
                    new_order["txn_ref"],
                    new_order["crop"],
                    new_order.get("image_url", ""),
                    new_order["farmer"],
                    new_order["farm_location"],
                    new_order["buyer_name"],
                    new_order["buyer_email"],
                    new_order["buyer_phone"],
                    new_order["buyer_address"],
                    new_order["delivery_address"],
                    new_order["quantity_kg"],
                    new_order["price_per_kg"],
                    new_order["crop_total"],
                    new_order["crop_subtotal"],
                    new_order["delivery_mode"],
                    new_order["logistics_partner"],
                    new_order["tracking_id"],
                    new_order["delivery_fee"],
                    new_order["grand_total"],
                    new_order["customer_savings"],
                    new_order["payment_method"],
                    new_order.get("payment_detail", ""),
                    new_order["payment_status"],
                    new_order["order_status"],
                    1 if new_order.get("email_sent") else 0,
                    new_order.get("delivery_slot", "Dawn Harvest (6 AM - 9 AM)"),
                    new_order.get("delivery_otp", ""),
                    new_order.get("escrow_status", "HELD"),
                    new_order.get("tracking_stage", "confirmed"),
                    float(new_order.get("food_miles_saved_km", 18.0)),
                    float(new_order.get("harit_credits_used", 0.0)),
                    float(new_order.get("harit_credits_earned", 5.0)),
                    1 if new_order.get("crate_return") else 0,
                    new_order.get("razorpay_order_id", ""),
                    new_order.get("razorpay_payment_id", ""),
                ),
            )
            conn.execute(
                """
                INSERT INTO order_items (
                    order_id, listing_id, crop, farmer, farm_location, price_per_kg, quantity_kg, subtotal
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_order["order_id"],
                    listing_id,
                    new_order["crop"],
                    new_order["farmer"],
                    new_order["farm_location"],
                    new_order["price_per_kg"],
                    new_order["quantity_kg"],
                    new_order["crop_total"],
                ),
            )
            buyer_em = (new_order.get("buyer_email") or "").strip().lower()
            if buyer_em:
                used = float(new_order.get("harit_credits_used", 0.0))
                earned = float(new_order.get("harit_credits_earned", 5.0))
                conn.execute(
                    "UPDATE users SET harit_credits = MAX(0, COALESCE(harit_credits, 25) - ? + ?) WHERE email = ?",
                    (used, earned, buyer_em),
                )
            return new_order, remaining_kg


def get_orders(email: str = "") -> list:
    with _LOCK:
        conn = _get_conn()
        target = (email or "").strip().lower()
        order_clause = "ORDER BY CASE WHEN order_id LIKE 'KS-ORD-%' THEN CAST(REPLACE(order_id, 'KS-ORD-', '') AS INTEGER) ELSE 0 END DESC, order_id DESC"
        if target:
            rows = conn.execute(
                f"SELECT * FROM orders WHERE lower(buyer_email) = ? {order_clause}", (target,)
            ).fetchall()
        else:
            rows = conn.execute(f"SELECT * FROM orders {order_clause}").fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["email_sent"] = bool(d["email_sent"])
            d["crate_return"] = bool(d.get("crate_return", 0))
            items = [
                dict(ir)
                for ir in conn.execute(
                    "SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC", (d["order_id"],)
                ).fetchall()
            ]
            d["items"] = items or [
                {
                    "listing_id": d["listing_id"],
                    "crop": d["crop"],
                    "farmer": d["farmer"],
                    "farm_location": d["farm_location"],
                    "price_per_kg": d["price_per_kg"],
                    "quantity_kg": d["quantity_kg"],
                    "subtotal": d["crop_subtotal"],
                }
            ]
            out.append(d)
        return out


from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

_ARGON2 = PasswordHasher()


def _hash_password(password: str, salt_hex: Optional[str] = None) -> str:
    if salt_hex:
        salt = bytes.fromhex(salt_hex)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100_000)
        return f"{salt.hex()}${digest.hex()}"
    return _ARGON2.hash(password)


def user_exists(email: str) -> bool:
    email_clean = (email or "").strip().lower()
    if not email_clean:
        return False
    with _LOCK:
        row = _get_conn().execute("SELECT 1 FROM users WHERE email = ?", (email_clean,)).fetchone()
        return row is not None


def get_user_basic(email: str) -> Optional[dict]:
    email_clean = (email or "").strip().lower()
    if not email_clean:
        return None
    with _LOCK:
        row = _get_conn().execute(
            "SELECT email, name, phone, role, provider, farm_location, password_hash FROM users WHERE email = ?",
            (email_clean,),
        ).fetchone()
        if not row:
            return None
        d = dict(row)
        d["has_password"] = bool(d.pop("password_hash", ""))
        return d


def verify_password_user(email: str, password: str, role: str) -> dict:
    email_clean = email.strip().lower()
    with _LOCK:
        conn = _get_conn()
        with conn:
            existing = conn.execute("SELECT * FROM users WHERE email = ?", (email_clean,)).fetchone()
            if not existing:
                raise LookupError("First time here? No account found for this email. Please create your account first.")
            if not existing["password_hash"]:
                raise LookupError("No password set for this account yet. Please create an account or use Email OTP.")
            stored_hash = existing["password_hash"]
            if stored_hash.startswith("$argon2"):
                try:
                    _ARGON2.verify(stored_hash, password)
                except VerifyMismatchError:
                    raise PermissionError("Incorrect email or password.")
                if _ARGON2.check_needs_rehash(stored_hash):
                    conn.execute("UPDATE users SET password_hash = ? WHERE email = ?", (_ARGON2.hash(password), email_clean))
            else:
                salt_hex = stored_hash.split("$", 1)[0]
                candidate = _hash_password(password, salt_hex)
                if not hmac.compare_digest(stored_hash, candidate):
                    raise PermissionError("Incorrect email or password.")
                # Upgrade legacy PBKDF2 hash to Argon2id transparently
                conn.execute("UPDATE users SET password_hash = ? WHERE email = ?", (_ARGON2.hash(password), email_clean))
            conn.execute("UPDATE users SET role = ? WHERE email = ?", (role, email_clean))
            final_ref = existing["referral_code"] if "referral_code" in existing.keys() and existing["referral_code"] else _make_referral_code(email_clean, existing["name"])
            conn.execute("UPDATE users SET referral_code = ? WHERE email = ? AND COALESCE(referral_code, '') = ''", (final_ref, email_clean))
            return {
                "name": existing["name"],
                "email": email_clean,
                "phone": existing["phone"],
                "role": role,
                "provider": "password",
                "farmLocation": existing["farm_location"],
                "referral_code": final_ref,
            }


def _make_referral_code(email: str, name: str = "") -> str:
    prefix_src = "".join(ch for ch in (name or email.split("@")[0]).upper() if ch.isalnum())[:4] or "KISN"
    digest = hashlib.sha256((email or "").strip().lower().encode("utf-8")).hexdigest()[:4].upper()
    return f"KS-{prefix_src}{digest}"


def find_referrer_by_code(code: str) -> Optional[dict]:
    clean = (code or "").strip().upper()
    if not clean:
        return None
    with _LOCK:
        row = _get_conn().execute(
            "SELECT email, name, referral_code FROM users WHERE UPPER(referral_code) = ?",
            (clean,),
        ).fetchone()
        return dict(row) if row else None


def apply_referral_for_new_user(new_email: str, code: str) -> Optional[dict]:
    clean_code = (code or "").strip().upper()
    em = (new_email or "").strip().lower()
    if not clean_code or not em:
        return None
    with _LOCK:
        conn = _get_conn()
        with conn:
            new_row = conn.execute(
                "SELECT email, name, referred_by FROM users WHERE email = ?",
                (em,),
            ).fetchone()
            if not new_row or (new_row["referred_by"] or "").strip():
                return None
            ref_row = conn.execute(
                "SELECT email, name, referral_code FROM users WHERE UPPER(referral_code) = ?",
                (clean_code,),
            ).fetchone()
            if not ref_row or ref_row["email"].lower() == em:
                return None
            conn.execute(
                "UPDATE users SET referred_by = ?, harit_credits = COALESCE(harit_credits, 25.0) + 15.0 WHERE email = ?",
                (ref_row["email"], em),
            )
            conn.execute(
                "UPDATE users SET harit_credits = COALESCE(harit_credits, 25.0) + 25.0, referral_count = COALESCE(referral_count, 0) + 1 WHERE email = ?",
                (ref_row["email"],),
            )
            return {
                "referrer_email": ref_row["email"],
                "referrer_name": ref_row["name"],
                "code": ref_row["referral_code"],
                "new_user_bonus": 15.0,
                "referrer_bonus": 25.0,
            }


def register_password_user(email: str, password: str, name: str, phone: str, role: str) -> dict:
    email_clean = email.strip().lower()
    now_iso = datetime.now(timezone.utc).isoformat()
    ref_code = _make_referral_code(email_clean, name)
    with _LOCK:
        conn = _get_conn()
        with conn:
            existing = conn.execute("SELECT * FROM users WHERE email = ?", (email_clean,)).fetchone()
            if existing and existing["password_hash"]:
                raise ValueError("An account with this email already exists. Please Sign In.")
            pwd_hash = _hash_password(password)
            final_ref = (existing["referral_code"] if existing and existing["referral_code"] else ref_code)
            conn.execute(
                """
                INSERT INTO users (email, name, phone, role, password_hash, provider, farm_location, referral_code, created_at)
                VALUES (?, ?, ?, ?, ?, 'password', '', ?, ?)
                ON CONFLICT(email) DO UPDATE SET
                    name = excluded.name,
                    phone = excluded.phone,
                    role = excluded.role,
                    password_hash = excluded.password_hash,
                    referral_code = CASE WHEN COALESCE(users.referral_code, '') = '' THEN excluded.referral_code ELSE users.referral_code END
                """,
                (email_clean, name, phone, role, pwd_hash, final_ref, now_iso),
            )
            return {
                "name": name,
                "email": email_clean,
                "phone": phone,
                "role": role,
                "provider": "password",
                "farmLocation": "",
                "referral_code": final_ref,
            }


def verify_or_create_password_user(email: str, password: str, name: str, phone: str, role: str) -> dict:
    email_clean = email.strip().lower()
    now_iso = datetime.now(timezone.utc).isoformat()
    with _LOCK:
        conn = _get_conn()
        with conn:
            existing = conn.execute("SELECT * FROM users WHERE email = ?", (email_clean,)).fetchone()
            if existing and existing["password_hash"]:
                salt_hex = existing["password_hash"].split("$", 1)[0]
                candidate = _hash_password(password, salt_hex)
                if not hmac.compare_digest(existing["password_hash"], candidate):
                    raise PermissionError("Incorrect email or password.")
                conn.execute("UPDATE users SET role = ? WHERE email = ?", (role, email_clean))
                return {
                    "name": existing["name"],
                    "email": email_clean,
                    "phone": existing["phone"],
                    "role": role,
                    "provider": "password",
                    "farmLocation": existing["farm_location"],
                }

            pwd_hash = _hash_password(password)
            conn.execute(
                """
                INSERT INTO users (email, name, phone, role, password_hash, provider, farm_location, created_at)
                VALUES (?, ?, ?, ?, ?, 'password', '', ?)
                ON CONFLICT(email) DO UPDATE SET
                    name = excluded.name,
                    role = excluded.role,
                    password_hash = excluded.password_hash
                """,
                (email_clean, name, phone, role, pwd_hash, now_iso),
            )
            return {
                "name": name,
                "email": email_clean,
                "phone": phone,
                "role": role,
                "provider": "password",
                "farmLocation": "",
            }


def upsert_oauth_user(email: str, name: str, phone: str, role: str, provider: str) -> dict:
    email_clean = email.strip().lower()
    now_iso = datetime.now(timezone.utc).isoformat()
    ref_code = _make_referral_code(email_clean, name)
    with _LOCK:
        conn = _get_conn()
        with conn:
            existing = conn.execute("SELECT referral_code FROM users WHERE email = ?", (email_clean,)).fetchone()
            final_ref = (existing["referral_code"] if existing and existing["referral_code"] else ref_code)
            conn.execute(
                """
                INSERT INTO users (email, name, phone, role, password_hash, provider, farm_location, referral_code, created_at)
                VALUES (?, ?, ?, ?, '', ?, '', ?, ?)
                ON CONFLICT(email) DO UPDATE SET
                    name = excluded.name,
                    role = excluded.role,
                    provider = excluded.provider,
                    referral_code = CASE WHEN COALESCE(users.referral_code, '') = '' THEN excluded.referral_code ELSE users.referral_code END
                """,
                (email_clean, name, phone, role, provider, final_ref, now_iso),
            )
            return {
                "name": name,
                "email": email_clean,
                "phone": phone,
                "role": role,
                "provider": provider,
                "farmLocation": "",
                "referral_code": final_ref,
            }


def insert_support_ticket(ticket: dict) -> dict:
    with _LOCK:
        conn = _get_conn()
        with conn:
            conn.execute(
                """
                INSERT INTO support_tickets (ticket_id, name, contact, category, subject, description, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ticket["ticket_id"],
                    ticket["name"],
                    ticket["contact"],
                    ticket["category"],
                    ticket.get("subject", ""),
                    ticket["description"],
                    ticket["created_at"],
                ),
            )
            return ticket


def get_support_tickets() -> list:
    with _LOCK:
        conn = _get_conn()
        rows = conn.execute("SELECT * FROM support_tickets ORDER BY created_at DESC").fetchall()
        return [dict(r) for r in rows]
