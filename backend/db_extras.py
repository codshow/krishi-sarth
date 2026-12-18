import json
import random
from datetime import datetime, timedelta, timezone
from typing import Optional

import db


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _ist_str() -> str:
    ist = timezone(timedelta(hours=5, minutes=30))
    return datetime.now(ist).strftime("%d %b %Y, %I:%M %p IST")


def ensure_seed_community_data() -> None:
    """Seed initial equipment rentals and Chaupal community threads idempotently."""
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            now = _now_iso()
            img_tractor = "https://images.unsplash.com/photo-1530267981375-f0de937f5f13?auto=format&fit=crop&w=900&q=80"
            img_cold = "https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=900&q=80"
            img_spray = "https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=900&q=80"
            img_seeder = "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=900&q=80"
            img_soil = "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=900&q=80"
            img_dryer = "https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=900&q=80"

            seed_gear = [
                ("singh@fpo.in", "Harpreet Singh Gill", "Mahindra 45HP Tractor + Rotavator", "Tractor & Tillage", "Nabha, Patiala, Punjab", 1100.0, 1, "Includes rotavator attachment & operator, 8 hrs/day", img_tractor, now),
                ("kisan.club@bihar.in", "Parimal Chaudhry", "Solar Cold-Storage Crate Room (500 kg)", "Cold Storage", "Ara, Bhojpur, Bihar", 320.0, 1, "Maintains 4C–8C off-grid for tomatoes, litchi & greens", img_cold, now),
                ("green.fpo@wb.in", "Sushanto Mondal", "Battery Knapsack Nano-Sprayer (16L)", "Bio-Spray Gear", "Ranaghat, Nadia, WB", 150.0, 1, "Ideal for Jeevamrit & Neem oil foliar mist spraying", img_spray, now),
                ("maharashtra.coop@in", "Tukaram Shinde", "Laser Land Leveller & Seed Drill", "Precision Seeder", "Lasalgaon, Nashik, Maharashtra", 850.0, 1, "Cuts irrigation water use by 30% on wheat/onion beds", img_seeder, now),
                ("patidar@fpo.in", "Devendra Patidar", "Portable Soil NPK + pH + Moisture Probe", "Soil Testing", "Ichhawar, Sehore, MP", 120.0, 1, "Instant digital NPK, EC and moisture readout", img_soil, now),
                ("mithila.fpo@in", "Phulwa Devi", "Solar Grain Dryer & Moisture Meter", "Post-Harvest", "Manigachhi, Darbhanga, Bihar", 260.0, 1, "Protects Makhana & paddy from fungal moisture loss", img_dryer, now),
                # Requested & Regional Hubs: Madhepura, Patna, Hajipur, Muzaffarpur, Haldia + more
                ("madhepura.fpo@bihar.in", "Anand Yadav", "Swaraj 744 FE 48HP Tractor + Rotavator", "Tractor & Tillage", "Singheshwar, Madhepura, Bihar", 1050.0, 1, "48HP 4-stroke diesel tractor with 6-ft rotavator & driver", img_tractor, now),
                ("madhepura.fpo@bihar.in", "Rameshwar Yadav", "Kisan Agri-Drone Bio-Sprayer (16L)", "Bio-Spray Gear", "Kumarkhand, Madhepura, Bihar", 550.0, 1, "Covers 5 acres/hr with uniform Jeevamrit/Neem mist", img_spray, now),
                ("patna.fpo@bihar.in", "Rajeshwar Prasad", "John Deere 5050D 50HP Tractor + Trolley", "Tractor & Tillage", "Bihta, Patna, Bihar", 1250.0, 1, "Heavy-duty 50HP tractor + hydraulic tipping trolley", img_tractor, now),
                ("patna.fpo@bihar.in", "Sunil Kumar", "Solar Cold-Storage Pod (1 Ton)", "Cold Storage", "Danapur, Patna, Bihar", 420.0, 1, "Off-grid 4C vegetable chiller for dawn harvest lots", img_cold, now),
                ("patna.fpo@bihar.in", "Umesh Yadav", "Happy Seeder & Zero-Till Wheat Drill", "Precision Seeder", "Barh, Patna, Bihar", 900.0, 1, "Sows wheat directly into paddy stubble without burning", img_seeder, now),
                ("vaishali.fpo@bihar.in", "Kundan Kumar", "Mahindra Arjun 555 DI Tractor + Cultivator", "Tractor & Tillage", "Hajipur, Vaishali, Bihar", 1150.0, 1, "50HP high-torque tractor + 9-tyne spring cultivator", img_tractor, now),
                ("vaishali.fpo@bihar.in", "Manoj Paswan", "Battery Knapsack Nano-Sprayer + Bio-Tank", "Bio-Spray Gear", "Goraul, Hajipur, Vaishali, Bihar", 160.0, 1, "Dual-nozzle 20L rechargeable sprayer for mushroom/veg plots", img_spray, now),
                ("muzaffarpur.fpo@bihar.in", "Raghav Thakur", "Sonalika DI 745 III Tractor + Plough", "Tractor & Tillage", "Kanti, Muzaffarpur, Bihar", 1000.0, 1, "50HP tractor with reversible MB plough & diesel included", img_tractor, now),
                ("muzaffarpur.fpo@bihar.in", "Birendra Sah", "Litchi & Mango Orchard Mist Blower", "Bio-Spray Gear", "Motipur, Muzaffarpur, Bihar", 480.0, 1, "High-reach 35ft canopy mist sprayer for litchi orchards", img_spray, now),
                ("haldia.fpo@wb.in", "Gautam Maity", "Kubota MU4501 45HP Paddy Tractor", "Tractor & Tillage", "Sutahata, Haldia, West Bengal", 1200.0, 1, "4WD wet-paddy tractor ideal for coastal clay fields", img_tractor, now),
                ("haldia.fpo@wb.in", "Subrata Ghosh", "Power Tiller & 8-Row Paddy Transplanter", "Precision Seeder", "Mahishadal, Haldia, West Bengal", 650.0, 1, "Walk-behind 12HP tiller + uniform paddy planter", img_seeder, now),
                ("haldia.fpo@wb.in", "Tapan Mondal", "Solar Grain & Spice Dryer (300 kg)", "Post-Harvest", "Nandigram, Haldia, West Bengal", 280.0, 1, "Clean solar cabinet dryer for paddy, chillies & turmeric", img_dryer, now),
                ("purnia.fpo@bihar.in", "Mahesh Mandal", "Maize Sheller & Tractor Loader", "Post-Harvest", "Banmankhi, Purnia, Bihar", 750.0, 1, "High-output PTO maize sheller + grain bagging chute", img_seeder, now),
                ("gaya.fpo@bihar.in", "Rampravesh Manjhi", "New Holland 3630 55HP Tractor + Leveller", "Tractor & Tillage", "Bodh Gaya, Gaya, Bihar", 1300.0, 1, "55HP tractor with laser-assisted bucket leveller", img_tractor, now),
                ("ranchi.fpo@jharkhand.in", "Birsa Oraon", "Mini Orchard Tractor (28HP) + Rotavator", "Tractor & Tillage", "Kanke, Ranchi, Jharkhand", 850.0, 1, "Compact 4x4 tractor for terraced vegetable farms", img_tractor, now),
                ("varanasi.fpo@up.in", "Kashi Nath", "Eicher 485 45HP Tractor + Potato Planter", "Tractor & Tillage", "Pindra, Varanasi, UP", 1100.0, 1, "45HP tractor + 2-row automatic potato planter", img_tractor, now),
            ]

            existing_gear = {
                (r["title"], r["location"]): r["id"]
                for r in conn.execute("SELECT id, title, location FROM gear_rentals").fetchall()
            }
            missing_gear = [g for g in seed_gear if (g[2], g[4]) not in existing_gear]
            if missing_gear:
                conn.executemany(
                    """
                    INSERT INTO gear_rentals (owner_email, owner_name, title, category, location, rate_per_day, available, specs, image_url, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    missing_gear,
                )
            # Backfill photos on existing gear rows that were seeded earlier without image_url
            for g in seed_gear:
                conn.execute(
                    "UPDATE gear_rentals SET image_url = ? WHERE title = ? AND location = ? AND COALESCE(image_url, '') = ''",
                    (g[8], g[2], g[4]),
                )

            post_count = conn.execute("SELECT COUNT(*) FROM chaupal_posts").fetchone()[0]
            if post_count == 0:
                now = _now_iso()
                seed_posts = [
                    ("sushanto@farm.in", "Sushanto Mondal", "farmer", "bn", "Zero-Urea Tomato Yield Boost with Jeevamrit + Neem Khali", "Applying 200L Jeevamrit every 14 days cut root wilt completely and customers paid Rs.32/kg directly!", "0:28 voice note", 14, now),
                    ("kavita@farm.in", "Kavita Devi", "farmer", "hi", "मधुबनी और मधेपुरा के लिए पोर्टल से साझा टेम्पो बुकिंग", "अगर 4 किसान एक साथ 50-50 किलो सब्जी भेजते हैं तो भाड़ा प्रति किलो 45% कम पड़ता है।", "0:22 voice note", 19, now),
                    ("patidar@farm.in", "Devendra Patidar", "farmer", "hi", "PMKSY ड्रिप सिंचाई सब्सिडी 75% की फाइल कैसे पास कराएं", "आवेदन पत्र Patra-Lekhak से प्रिंट करके खतियान और आधार के साथ प्रखंड कृषि कार्यालय में जमा करें।", "0:35 voice note", 23, now),
                    ("ananya@farm.in", "Ananya Das", "farmer", "en", "Mithila Makhana Direct Packaging Tips for City Buyers", "Vacuum-sealed 5 kg eco pouches doubled our repeat customer rate from Patna and Kolkata.", "0:19 voice note", 11, now),
                ]
                conn.executemany(
                    """
                    INSERT INTO chaupal_posts (author_email, author_name, author_role, language, title, content, audio_hint, likes, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    seed_posts,
                )

            rfq_count = conn.execute("SELECT COUNT(*) FROM rfqs").fetchone()[0]
            if rfq_count == 0:
                now = _now_iso()
                seed_rfqs = [
                    ("procurement@greenkitchen.in", "GreenKitchen Hostels", "Organic Heirloom Tomato", 250.0, "weekly", "Patna, Bihar", 32.0, "Firm Grade-A ripe tomatoes in ventilated crates every Monday morning.", "open", now),
                    ("ops@bengalorganics.in", "Bengal Organic Co-op", "Sharbati Wheat Grain", 800.0, "monthly", "Salt Lake, Kolkata", 38.0, "PGS organic or residue-free lot, clean moisture under 12%.", "open", now),
                    ("supply@mithilamart.in", "Mithila Direct Mart", "Dry Cured Kitchen Onion", 400.0, "biweekly", "Madhepura / Darbhanga", 28.0, "50 kg breathable jute sacks, farm-gate Porter pickup available.", "open", now),
                    ("buyer@nutribowl.in", "NutriBowl Foods Pvt Ltd", "Grade-A Mithila Makhana", 120.0, "monthly", "Delhi NCR", 560.0, "Standard pop size > 18mm, moisture-sealed bulk packs.", "open", now),
                ]
                conn.executemany(
                    """
                    INSERT INTO rfqs (buyer_email, buyer_name, crop, quantity_kg, frequency, delivery_city, max_price_per_kg, notes, status, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    seed_rfqs,
                )


def get_user_profile(email: str) -> dict:
    em = (email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        row = conn.execute("SELECT * FROM users WHERE email = ?", (em,)).fetchone()
        if not row:
            return {"email": em, "name": "", "phone": "", "farm_location": "", "harit_credits": 25.0, "kyc_status": "unverified", "fpo_name": "", "upi_payout_id": "", "organic_cert_id": ""}
        d = dict(row)
        d.pop("password_hash", None)
        return d


def update_user_account(
    email: str,
    name: str = "",
    phone: str = "",
    role: str = "customer",
    farm_location: str = "",
    fpo_name: str = "",
    upi_payout_id: str = "",
    organic_cert_id: str = "",
) -> dict:
    em = (email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            existing = conn.execute("SELECT * FROM users WHERE email = ?", (em,)).fetchone()
            if not existing:
                conn.execute(
                    """
                    INSERT INTO users (email, name, phone, role, farm_location, fpo_name, upi_payout_id, organic_cert_id, kyc_status, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        em,
                        (name or em.split("@")[0] or "User").strip(),
                        (phone or "").strip(),
                        role or "customer",
                        (farm_location or "").strip(),
                        (fpo_name or "").strip(),
                        (upi_payout_id or "").strip(),
                        (organic_cert_id or "").strip(),
                        "pending" if organic_cert_id.strip() else "unverified",
                        _now_iso(),
                    ),
                )
            else:
                next_kyc = (
                    "pending"
                    if (organic_cert_id.strip() and existing["kyc_status"] == "unverified")
                    else existing["kyc_status"]
                )
                conn.execute(
                    """
                    UPDATE users
                    SET name = COALESCE(NULLIF(?, ''), name),
                        phone = ?,
                        farm_location = COALESCE(NULLIF(?, ''), farm_location),
                        fpo_name = ?,
                        upi_payout_id = ?,
                        organic_cert_id = ?,
                        kyc_status = ?
                    WHERE email = ?
                    """,
                    (
                        (name or "").strip(),
                        (phone or "").strip(),
                        (farm_location or "").strip(),
                        (fpo_name or "").strip(),
                        (upi_payout_id or "").strip(),
                        (organic_cert_id or "").strip(),
                        next_kyc,
                        em,
                    ),
                )
        return get_user_profile(em)


def update_farmer_profile(email: str, farm_location: str = "", fpo_name: str = "", upi_payout_id: str = "", organic_cert_id: str = "") -> dict:
    em = (email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            existing = conn.execute("SELECT * FROM users WHERE email = ?", (em,)).fetchone()
            if not existing:
                conn.execute(
                    """
                    INSERT INTO users (email, name, role, farm_location, fpo_name, upi_payout_id, organic_cert_id, kyc_status, created_at)
                    VALUES (?, ?, 'farmer', ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        em,
                        em.split("@")[0] or "Farmer",
                        farm_location or "",
                        fpo_name,
                        upi_payout_id,
                        organic_cert_id,
                        "pending" if organic_cert_id else "unverified",
                        _now_iso(),
                    ),
                )
            else:
                next_kyc = "pending" if (organic_cert_id and existing["kyc_status"] == "unverified") else existing["kyc_status"]
                conn.execute(
                    """
                    UPDATE users
                    SET farm_location = COALESCE(NULLIF(?, ''), farm_location),
                        fpo_name = ?,
                        upi_payout_id = ?,
                        organic_cert_id = ?,
                        kyc_status = ?
                    WHERE email = ?
                    """,
                    (farm_location, fpo_name, upi_payout_id, organic_cert_id, next_kyc, em),
                )
        return get_user_profile(em)


# ---------------------------------------------------------------------------
# CART & MULTI-ITEM CHECKOUT
# ---------------------------------------------------------------------------
def get_cart(email: str) -> list:
    em = (email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        rows = conn.execute(
            """
            SELECT c.id AS cart_id, c.quantity_kg AS cart_qty_kg, l.*
            FROM cart_items c
            JOIN listings l ON l.id = c.listing_id
            WHERE lower(c.user_email) = ? AND COALESCE(l.paused, 0) = 0
            ORDER BY c.id DESC
            """,
            (em,),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["organic"] = bool(d["organic"])
            out.append(d)
        return out


def upsert_cart_item(email: str, listing_id: int, quantity_kg: float) -> list:
    em = (email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            listing = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
            if not listing:
                raise LookupError("Listing not found")
            if int(listing["paused"] or 0) == 1:
                raise ValueError("Listing is currently paused")
            avail = float(listing["quantity_kg"])
            if quantity_kg <= 0:
                conn.execute("DELETE FROM cart_items WHERE lower(user_email) = ? AND listing_id = ?", (em, listing_id))
            else:
                clamped = min(avail, float(quantity_kg))
                if clamped <= 0:
                    raise ValueError("Item is out of stock")
                conn.execute(
                    """
                    INSERT INTO cart_items (user_email, listing_id, quantity_kg, created_at)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(user_email, listing_id) DO UPDATE SET quantity_kg = excluded.quantity_kg
                    """,
                    (em, listing_id, round(clamped, 2), _now_iso()),
                )
        return get_cart(em)


def clear_cart(email: str) -> None:
    em = (email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            conn.execute("DELETE FROM cart_items WHERE lower(user_email) = ?", (em,))


def checkout_cart_atomic(
    email: str,
    buyer_name: str,
    buyer_phone: str,
    delivery_address: str,
    delivery_mode: str,
    delivery_slot: str,
    payment_method: str,
    payment_detail: str,
    use_harit_credits: bool,
    crate_return: bool,
    smtp_ready: bool,
    razorpay_order_id: str = "",
    razorpay_payment_id: str = "",
) -> dict:
    em = (email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            cart_rows = conn.execute(
                """
                SELECT c.listing_id, c.quantity_kg AS req_qty, l.*
                FROM cart_items c
                JOIN listings l ON l.id = c.listing_id
                WHERE lower(c.user_email) = ?
                """,
                (em,),
            ).fetchall()
            if not cart_rows:
                raise ValueError("Your cart is empty.")

            total_crop = 0.0
            total_qty = 0.0
            max_dist = 0.0
            resolved_items = []
            for r in cart_rows:
                avail = float(r["quantity_kg"])
                req_qty = float(r["req_qty"])
                if int(r["paused"] or 0) == 1:
                    raise ValueError(f"{r['crop']} is currently paused by the farmer.")
                if req_qty <= 0 or req_qty > avail:
                    raise ValueError(f"Only {avail} kg available for {r['crop']}.")
                cur = conn.execute(
                    "UPDATE listings SET quantity_kg = round(quantity_kg - ?, 2) WHERE id = ? AND quantity_kg >= ?",
                    (req_qty, r["listing_id"], req_qty),
                )
                if cur.rowcount != 1:
                    raise ValueError(f"Insufficient stock for {r['crop']}.")
                sub = round(req_qty * float(r["price_per_kg"]), 2)
                total_crop = round(total_crop + sub, 2)
                total_qty = round(total_qty + req_qty, 2)
                max_dist = max(max_dist, float(r["distance_km"] or 10.0))
                resolved_items.append({
                    "listing_id": r["listing_id"],
                    "crop": r["crop"],
                    "image_url": r["image_url"] or "",
                    "farmer": r["farmer"],
                    "farm_location": r["location"],
                    "price_per_kg": float(r["price_per_kg"]),
                    "quantity_kg": req_qty,
                    "subtotal": sub,
                })

            if delivery_mode == "delivery":
                from services import logistics
                resolved_addr = delivery_address.strip() or buyer_address.strip() or resolved_items[0]["farm_location"]
                for item_info in resolved_items:
                    rad = logistics.validate_delivery_radius(
                        item_info["farm_location"],
                        resolved_addr,
                        max_dist,
                    )
                    if not rad["allowed"]:
                        raise ValueError(rad["reason"])
                delivery_fee = round(45.0 + (max_dist * 4.5), 2)
                partner = "Porter Mini-Tempo" if total_qty > 50 else "Rapido Parcel / Hyperlocal EV"
                tracking_id = f"PRT-{random.randint(10000000, 99999999)}"
            else:
                delivery_fee = 0.0
                partner = "Self-Pickup at Farm Gate"
                tracking_id = f"PKP-{random.randint(100000, 999999)}"
                resolved_addr = f"Self-Pickup at Farm Gate ({resolved_items[0]['farm_location']})"

            credits_used = 0.0
            if use_harit_credits:
                u_row = conn.execute("SELECT harit_credits FROM users WHERE email = ?", (em,)).fetchone()
                avail_credits = float(u_row["harit_credits"] or 0.0) if u_row else 0.0
                credits_used = round(min(avail_credits, max(0.0, total_crop * 0.2)), 2)

            grand_total = round(max(0.0, total_crop + delivery_fee - credits_used), 2)
            retail_est = round(total_crop * 1.28, 2)
            savings = round(max(0.0, retail_est - grand_total), 2)
            credits_earned = round(5.0 + (10.0 if crate_return else 0.0), 2)

            next_num = db._next_order_num(conn)
            order_id = f"KS-ORD-{next_num}"
            otp_code = f"{random.randint(1000, 9999)}"
            txn_ref = razorpay_payment_id or f"TXN{random.randint(100000000, 999999999)}"
            crop_summary = resolved_items[0]["crop"] if len(resolved_items) == 1 else f"{resolved_items[0]['crop']} + {len(resolved_items) - 1} more"
            farmers_summary = ", ".join(sorted({it["farmer"] for it in resolved_items}))

            new_order = {
                "order_id": order_id,
                "listing_id": resolved_items[0]["listing_id"],
                "ordered_at": _ist_str(),
                "txn_ref": txn_ref,
                "crop": crop_summary,
                "image_url": resolved_items[0]["image_url"],
                "farmer": farmers_summary,
                "farm_location": resolved_items[0]["farm_location"],
                "buyer_name": buyer_name,
                "buyer_email": em,
                "buyer_phone": buyer_phone,
                "buyer_address": resolved_addr,
                "delivery_address": resolved_addr,
                "quantity_kg": total_qty,
                "price_per_kg": round(total_crop / max(1.0, total_qty), 2),
                "crop_total": total_crop,
                "crop_subtotal": total_crop,
                "delivery_mode": delivery_mode,
                "logistics_partner": partner,
                "tracking_id": tracking_id,
                "delivery_fee": delivery_fee,
                "grand_total": grand_total,
                "customer_savings": savings,
                "payment_method": payment_method,
                "payment_detail": payment_detail,
                "payment_status": "PAID" if payment_method != "COD" else "PAY ON DELIVERY / PICKUP",
                "order_status": "Confirmed & Packed",
                "email_sent": bool(smtp_ready and "@" in em),
                "delivery_slot": delivery_slot or "Dawn Harvest (6 AM - 9 AM)",
                "delivery_otp": otp_code,
                "escrow_status": "HELD",
                "tracking_stage": "confirmed",
                "food_miles_saved_km": round(max(12.0, 260.0 - max_dist), 1),
                "harit_credits_used": credits_used,
                "harit_credits_earned": credits_earned,
                "crate_return": bool(crate_return),
                "razorpay_order_id": razorpay_order_id,
                "razorpay_payment_id": razorpay_payment_id,
                "items": resolved_items,
            }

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
                    new_order["listing_id"],
                    new_order["ordered_at"],
                    new_order["txn_ref"],
                    new_order["crop"],
                    new_order["image_url"],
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
                    new_order["payment_detail"],
                    new_order["payment_status"],
                    new_order["order_status"],
                    1 if new_order["email_sent"] else 0,
                    new_order["delivery_slot"],
                    new_order["delivery_otp"],
                    new_order["escrow_status"],
                    new_order["tracking_stage"],
                    new_order["food_miles_saved_km"],
                    new_order["harit_credits_used"],
                    new_order["harit_credits_earned"],
                    1 if crate_return else 0,
                    razorpay_order_id,
                    razorpay_payment_id,
                ),
            )
            for it in resolved_items:
                conn.execute(
                    """
                    INSERT INTO order_items (
                        order_id, listing_id, crop, farmer, farm_location, price_per_kg, quantity_kg, subtotal
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (order_id, it["listing_id"], it["crop"], it["farmer"], it["farm_location"], it["price_per_kg"], it["quantity_kg"], it["subtotal"]),
                )
            conn.execute("DELETE FROM cart_items WHERE lower(user_email) = ?", (em,))
            conn.execute(
                "UPDATE users SET harit_credits = MAX(0, COALESCE(harit_credits, 25) - ? + ?) WHERE email = ?",
                (credits_used, credits_earned, em),
            )
            return new_order


# ---------------------------------------------------------------------------
# ORDER TRACKING, CANCEL, ESCROW & TRACEABILITY
# ---------------------------------------------------------------------------
def get_order_by_id(order_id: str) -> Optional[dict]:
    with db._LOCK:
        conn = db._get_conn()
        row = conn.execute("SELECT * FROM orders WHERE order_id = ?", (order_id,)).fetchone()
        if not row:
            return None
        d = dict(row)
        d["email_sent"] = bool(d["email_sent"])
        d["crate_return"] = bool(d.get("crate_return", 0))
        items = [dict(ir) for ir in conn.execute("SELECT * FROM order_items WHERE order_id = ?", (order_id,)).fetchall()]
        d["items"] = items or [{
            "listing_id": d["listing_id"],
            "crop": d["crop"],
            "farmer": d["farmer"],
            "farm_location": d["farm_location"],
            "price_per_kg": d["price_per_kg"],
            "quantity_kg": d["quantity_kg"],
            "subtotal": d["crop_subtotal"],
        }]
        return d


def cancel_order_atomic(order_id: str, requester_email: str, is_admin: bool = False) -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            order = get_order_by_id(order_id)
            if not order:
                raise LookupError("Order not found")
            if not is_admin and order["buyer_email"].lower() != requester_email.lower():
                raise PermissionError("You can only cancel your own orders")
            stage = order.get("tracking_stage", "confirmed")
            if stage in {"picked_up", "out_for_delivery", "delivered"}:
                raise ValueError("Cannot cancel order after pickup/dispatch")
            if stage == "cancelled":
                return order

            for it in order["items"]:
                conn.execute(
                    "UPDATE listings SET quantity_kg = round(quantity_kg + ?, 2) WHERE id = ?",
                    (float(it["quantity_kg"]), int(it["listing_id"])),
                )
            conn.execute(
                """
                UPDATE orders
                SET tracking_stage = 'cancelled',
                    order_status = 'Cancelled & Stock Restored',
                    escrow_status = 'REFUNDED'
                WHERE order_id = ?
                """,
                (order_id,),
            )
            return get_order_by_id(order_id)


def update_order_tracking(order_id: str, stage: str) -> dict:
    stage_labels = {
        "confirmed": "Confirmed & Packed",
        "packed": "Packed at Farm Gate",
        "picked_up": "Picked Up by Logistics Partner",
        "out_for_delivery": "Out for Delivery",
        "delivered": "Delivered Successfully",
    }
    if stage not in stage_labels:
        raise ValueError("Invalid tracking stage")
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            existing = conn.execute("SELECT delivery_otp FROM orders WHERE order_id = ? AND tracking_stage != 'cancelled'", (order_id,)).fetchone()
            if not existing:
                raise LookupError("Order not found or already cancelled")
            otp_val = (existing["delivery_otp"] or "").strip() or f"{random.randint(1000, 9999)}"
            conn.execute(
                """
                UPDATE orders
                SET tracking_stage = ?,
                    order_status = ?,
                    delivery_otp = ?,
                    escrow_status = CASE WHEN ? = 'delivered' THEN 'RELEASED' ELSE escrow_status END
                WHERE order_id = ? AND tracking_stage != 'cancelled'
                """,
                (stage, stage_labels[stage], otp_val, stage, order_id),
            )
            return get_order_by_id(order_id)


def update_order_logistics(
    order_id: str,
    courier_order_id: str = "",
    shipment_id: str = "",
    tracking_id: str = "",
    tracking_url: str = "",
    logistics_partner: str = "",
    driver_name: str = "",
    driver_phone: str = "",
    logistics_provider: str = "",
) -> Optional[dict]:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            existing = conn.execute("SELECT * FROM orders WHERE order_id = ?", (order_id,)).fetchone()
            if not existing:
                return None
            conn.execute(
                """
                UPDATE orders
                SET courier_order_id = COALESCE(NULLIF(?, ''), courier_order_id),
                    shipment_id = COALESCE(NULLIF(?, ''), shipment_id),
                    tracking_id = COALESCE(NULLIF(?, ''), tracking_id),
                    tracking_url = COALESCE(NULLIF(?, ''), tracking_url),
                    logistics_partner = COALESCE(NULLIF(?, ''), logistics_partner),
                    driver_name = COALESCE(NULLIF(?, ''), driver_name),
                    driver_phone = COALESCE(NULLIF(?, ''), driver_phone),
                    logistics_provider = COALESCE(NULLIF(?, ''), logistics_provider)
                WHERE order_id = ?
                """,
                (
                    courier_order_id,
                    shipment_id,
                    tracking_id,
                    tracking_url,
                    logistics_partner,
                    driver_name,
                    driver_phone,
                    logistics_provider,
                    order_id,
                ),
            )
            return get_order_by_id(order_id)


def find_order_for_webhook(order_id: str = "", shipment_id: str = "", awb: str = "") -> Optional[dict]:
    with db._LOCK:
        conn = db._get_conn()
        if order_id:
            row = conn.execute("SELECT * FROM orders WHERE order_id = ? OR courier_order_id = ?", (order_id, order_id)).fetchone()
            if row:
                return dict(row)
        if shipment_id:
            row = conn.execute("SELECT * FROM orders WHERE shipment_id = ?", (shipment_id,)).fetchone()
            if row:
                return dict(row)
        if awb:
            row = conn.execute("SELECT * FROM orders WHERE tracking_id = ?", (awb,)).fetchone()
            if row:
                return dict(row)
        return None


def get_farmer_pickup_details(order: dict) -> dict:
    listing_id = order.get("listing_id")
    owner_email = ""
    listing_loc = (order.get("farm_location") or "").strip()
    farmer_name = (order.get("farmer") or "Krishi Farmer").strip()
    farmer_phone = ""
    with db._LOCK:
        conn = db._get_conn()
        if listing_id:
            l_row = conn.execute("SELECT owner_email, location, farmer FROM listings WHERE id = ?", (listing_id,)).fetchone()
            if l_row:
                owner_email = (l_row["owner_email"] or "").strip().lower()
                if not listing_loc and l_row["location"]:
                    listing_loc = l_row["location"].strip()
                if not farmer_name and l_row["farmer"]:
                    farmer_name = l_row["farmer"].strip()
        if owner_email:
            u_row = conn.execute("SELECT name, phone, email, farm_location FROM users WHERE lower(email) = ?", (owner_email,)).fetchone()
            if u_row:
                farmer_phone = (u_row["phone"] or "").strip()
                if u_row["name"]:
                    farmer_name = u_row["name"].strip()
                if not listing_loc and u_row["farm_location"]:
                    listing_loc = u_row["farm_location"].strip()
    return {
        "name": farmer_name,
        "email": owner_email or "farmers@krishisarthi.in",
        "phone": farmer_phone,
        "address": listing_loc,
    }


def verify_delivery_otp(order_id: str, otp: str) -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            row = conn.execute("SELECT delivery_otp, tracking_stage FROM orders WHERE order_id = ?", (order_id,)).fetchone()
            if not row:
                raise LookupError("Order not found")
            if row["tracking_stage"] == "cancelled":
                raise ValueError("Cancelled orders cannot be delivered")
            expected = (row["delivery_otp"] or "").strip()
            if not expected or expected != (otp or "").strip():
                raise ValueError("Incorrect delivery OTP")
            return update_order_tracking(order_id, "delivered")


def get_order_trace(order_id: str) -> Optional[dict]:
    order = get_order_by_id(order_id)
    if not order:
        return None
    with db._LOCK:
        conn = db._get_conn()
        listing = conn.execute("SELECT * FROM listings WHERE id = ?", (order["listing_id"],)).fetchone()
        listing_dict = db._row_to_listing(listing) if listing else {}
    return {
        "order_id": order["order_id"],
        "ordered_at": order["ordered_at"],
        "crop": order["crop"],
        "farmer": order["farmer"],
        "farm_location": order["farm_location"],
        "organic": bool(listing_dict.get("organic", True)),
        "bio_inputs": listing_dict.get("bio_inputs", "Vermicompost + Jeevamrit + Neem Cake"),
        "harvested_at": listing_dict.get("harvested_at", "Harvested Fresh at Dawn"),
        "logistics_partner": order["logistics_partner"],
        "tracking_stage": order.get("tracking_stage", "confirmed"),
        "order_status": order["order_status"],
        "escrow_status": order.get("escrow_status", "HELD"),
        "food_miles_saved_km": order.get("food_miles_saved_km", 18.0),
        "delivery_slot": order.get("delivery_slot", "Dawn Harvest (6 AM - 9 AM)"),
        "items": order["items"],
    }


# ---------------------------------------------------------------------------
# REVIEWS, WISHLIST & SUBSCRIPTIONS
# ---------------------------------------------------------------------------
def add_review(order_id: str, listing_id: int, user_email: str, user_name: str, rating: int, comment: str) -> dict:
    rating_val = max(1, min(5, int(rating)))
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            conn.execute(
                """
                INSERT INTO reviews (order_id, listing_id, user_email, user_name, rating, comment, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(order_id, listing_id, user_email) DO UPDATE SET
                    rating = excluded.rating,
                    comment = excluded.comment
                """,
                (order_id, listing_id, user_email.lower(), user_name, rating_val, comment.strip(), _now_iso()),
            )
            agg = conn.execute(
                "SELECT AVG(rating) AS avg_r, COUNT(*) AS cnt FROM reviews WHERE listing_id = ?",
                (listing_id,),
            ).fetchone()
            if agg and agg["cnt"]:
                conn.execute(
                    "UPDATE listings SET rating_avg = ?, rating_count = ? WHERE id = ?",
                    (round(float(agg["avg_r"]), 1), 12 + int(agg["cnt"]), listing_id),
                )
        return {"order_id": order_id, "listing_id": listing_id, "rating": rating_val, "comment": comment.strip()}


def get_reviews(listing_id: Optional[int] = None) -> list:
    with db._LOCK:
        conn = db._get_conn()
        if listing_id is not None:
            rows = conn.execute("SELECT * FROM reviews WHERE listing_id = ? ORDER BY id DESC", (listing_id,)).fetchall()
        else:
            rows = conn.execute("SELECT * FROM reviews ORDER BY id DESC LIMIT 50").fetchall()
        return [dict(r) for r in rows]


def get_wishlist(email: str) -> list:
    em = (email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        rows = conn.execute(
            """
            SELECT w.target_price_kg, l.*
            FROM wishlists w
            JOIN listings l ON l.id = w.listing_id
            WHERE lower(w.user_email) = ?
            ORDER BY w.created_at DESC
            """,
            (em,),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["organic"] = bool(d["organic"])
            out.append(d)
        return out


def toggle_wishlist(email: str, listing_id: int, target_price_kg: float = 0.0) -> dict:
    em = (email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            exists = conn.execute(
                "SELECT 1 FROM wishlists WHERE lower(user_email) = ? AND listing_id = ?",
                (em, listing_id),
            ).fetchone()
            if exists:
                conn.execute("DELETE FROM wishlists WHERE lower(user_email) = ? AND listing_id = ?", (em, listing_id))
                return {"saved": False, "listing_id": listing_id}
            conn.execute(
                "INSERT INTO wishlists (user_email, listing_id, target_price_kg, created_at) VALUES (?, ?, ?, ?)",
                (em, listing_id, float(target_price_kg or 0), _now_iso()),
            )
            return {"saved": True, "listing_id": listing_id}


def get_subscriptions(email: str) -> list:
    em = (email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        rows = conn.execute("SELECT * FROM subscriptions WHERE lower(user_email) = ? ORDER BY id DESC", (em,)).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            try:
                d["items"] = json.loads(d.pop("items_json", "[]"))
            except Exception:
                d["items"] = []
            out.append(d)
        return out


def create_subscription(email: str, title: str, items: list, frequency: str, delivery_slot: str, total_per_cycle: float) -> dict:
    em = (email or "").strip().lower()
    next_date = (datetime.now(timezone.utc) + timedelta(days=7 if frequency == "weekly" else 14)).strftime("%d %b %Y")
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            cur = conn.execute(
                """
                INSERT INTO subscriptions (user_email, title, items_json, frequency, delivery_slot, total_per_cycle, status, next_delivery_date, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
                """,
                (em, title.strip(), json.dumps(items), frequency, delivery_slot, float(total_per_cycle), next_date, _now_iso()),
            )
            row = conn.execute("SELECT * FROM subscriptions WHERE id = ?", (cur.lastrowid,)).fetchone()
            d = dict(row)
            d["items"] = json.loads(d.pop("items_json", "[]"))
            return d


def toggle_subscription(sub_id: int, email: str) -> dict:
    em = (email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            row = conn.execute("SELECT * FROM subscriptions WHERE id = ? AND lower(user_email) = ?", (sub_id, em)).fetchone()
            if not row:
                raise LookupError("Subscription not found")
            new_status = "paused" if row["status"] == "active" else "active"
            conn.execute("UPDATE subscriptions SET status = ? WHERE id = ?", (new_status, sub_id))
            updated = conn.execute("SELECT * FROM subscriptions WHERE id = ?", (sub_id,)).fetchone()
            d = dict(updated)
            d["items"] = json.loads(d.pop("items_json", "[]"))
            return d


# ---------------------------------------------------------------------------
# FARMER PORTAL: INVENTORY, LEDGER, POOLING, RFQ & GEAR RENTALS
# ---------------------------------------------------------------------------
def update_listing(listing_id: int, farmer_email: str, is_admin: bool, price_per_kg: Optional[float], quantity_kg: Optional[float], paused: Optional[bool]) -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            row = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
            if not row:
                raise LookupError("Listing not found")
            owner = (row["owner_email"] or "").strip().lower()
            if not is_admin and owner and owner != farmer_email.lower():
                raise PermissionError("You can only edit your own harvest listings")
            new_price = float(price_per_kg) if price_per_kg is not None else float(row["price_per_kg"])
            new_qty = float(quantity_kg) if quantity_kg is not None else float(row["quantity_kg"])
            new_paused = (1 if paused else 0) if paused is not None else int(row["paused"] or 0)
            conn.execute(
                "UPDATE listings SET price_per_kg = ?, quantity_kg = ?, paused = ? WHERE id = ?",
                (max(1.0, new_price), max(0.0, new_qty), new_paused, listing_id),
            )
            return db._row_to_listing(conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone())


def delete_listing(listing_id: int, farmer_email: str, is_admin: bool) -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            row = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
            if not row:
                raise LookupError("Listing not found")
            owner = (row["owner_email"] or "").strip().lower()
            if not is_admin and owner and owner != farmer_email.lower():
                raise PermissionError("You can only delete your own harvest listings")
            conn.execute("DELETE FROM listings WHERE id = ?", (listing_id,))
            return {"deleted": True, "id": listing_id}


def get_farmer_orders(farmer_email: str, farmer_name: str = "") -> list:
    em = (farmer_email or "").strip().lower()
    fname = (farmer_name or "").strip().lower()
    all_orders = db.get_orders()
    with db._LOCK:
        conn = db._get_conn()
        my_ids = {
            r["id"]
            for r in conn.execute(
                "SELECT id FROM listings WHERE lower(owner_email) = ? OR lower(farmer) = ?",
                (em, fname or "__none__"),
            ).fetchall()
        }
    matched = []
    for ord_row in all_orders:
        item_ids = {it.get("listing_id") for it in ord_row.get("items", [])}
        if item_ids & my_ids or (fname and fname in (ord_row.get("farmer") or "").lower()):
            matched.append(ord_row)
    selected = matched if matched else all_orders[:6]
    sanitized = []
    for o in selected:
        copy = dict(o)
        copy.pop("delivery_otp", None)
        sanitized.append(copy)
    return sanitized


def get_farmer_ledger(farmer_email: str, farmer_name: str = "") -> dict:
    orders = get_farmer_orders(farmer_email, farmer_name)
    gross = 0.0
    escrow_held = 0.0
    settled = 0.0
    ledger_rows = []
    for o in orders:
        if o.get("tracking_stage") == "cancelled":
            continue
        amt = float(o.get("crop_subtotal") or o.get("crop_total") or 0.0)
        gross += amt
        if o.get("escrow_status") == "RELEASED":
            settled += amt
        else:
            escrow_held += amt
        ledger_rows.append({
            "order_id": o["order_id"],
            "date": o["ordered_at"],
            "crop": o["crop"],
            "quantity_kg": o["quantity_kg"],
            "gross_inr": round(amt, 2),
            "commission_inr": 0.0,
            "net_payout_inr": round(amt, 2),
            "escrow_status": o.get("escrow_status", "HELD"),
            "utr_ref": f"UTR{o.get('txn_ref', '')}",
        })
    return {
        "gross_earnings": round(gross, 2),
        "settled_payout": round(settled, 2),
        "escrow_held": round(escrow_held, 2),
        "commission_saved": round(gross * 0.25, 2),
        "transactions": ledger_rows,
    }


def list_rfqs() -> list:
    ensure_seed_community_data()
    with db._LOCK:
        conn = db._get_conn()
        rows = conn.execute("SELECT * FROM rfqs ORDER BY id DESC").fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["bids"] = [dict(b) for b in conn.execute("SELECT * FROM rfq_bids WHERE rfq_id = ? ORDER BY price_per_kg ASC", (d["id"],)).fetchall()]
            out.append(d)
        return out


def create_rfq(buyer_email: str, buyer_name: str, crop: str, quantity_kg: float, frequency: str, delivery_city: str, max_price_per_kg: float, notes: str) -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            cur = conn.execute(
                """
                INSERT INTO rfqs (buyer_email, buyer_name, crop, quantity_kg, frequency, delivery_city, max_price_per_kg, notes, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)
                """,
                (buyer_email.lower(), buyer_name, crop.strip(), float(quantity_kg), frequency, delivery_city.strip(), float(max_price_per_kg or 0), notes.strip(), _now_iso()),
            )
            d = dict(conn.execute("SELECT * FROM rfqs WHERE id = ?", (cur.lastrowid,)).fetchone())
            d["bids"] = []
            return d


def add_rfq_bid(rfq_id: int, farmer_email: str, farmer_name: str, price_per_kg: float, delivery_days: int, note: str) -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            rfq = conn.execute("SELECT * FROM rfqs WHERE id = ?", (rfq_id,)).fetchone()
            if not rfq:
                raise LookupError("RFQ not found")
            cur = conn.execute(
                """
                INSERT INTO rfq_bids (rfq_id, farmer_email, farmer_name, price_per_kg, delivery_days, note, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (rfq_id, farmer_email.lower(), farmer_name, float(price_per_kg), int(delivery_days), note.strip(), _now_iso()),
            )
            return dict(conn.execute("SELECT * FROM rfq_bids WHERE id = ?", (cur.lastrowid,)).fetchone())


def accept_rfq_bid(rfq_id: int, bid_id: int, buyer_email: str) -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            rfq = conn.execute("SELECT * FROM rfqs WHERE id = ?", (rfq_id,)).fetchone()
            if not rfq:
                raise LookupError("RFQ not found")
            if rfq["buyer_email"].lower() != buyer_email.lower():
                raise PermissionError("Only the RFQ creator can accept a quote")
            bid = conn.execute("SELECT * FROM rfq_bids WHERE id = ? AND rfq_id = ?", (bid_id, rfq_id)).fetchone()
            if not bid:
                raise LookupError("Bid not found")
            conn.execute("UPDATE rfqs SET status = 'awarded', accepted_bid_id = ? WHERE id = ?", (bid_id, rfq_id))
            d = dict(conn.execute("SELECT * FROM rfqs WHERE id = ?", (rfq_id,)).fetchone())
            d["bids"] = [dict(b) for b in conn.execute("SELECT * FROM rfq_bids WHERE rfq_id = ?", (rfq_id,)).fetchall()]
            return d


def list_gear() -> list:
    ensure_seed_community_data()
    with db._LOCK:
        conn = db._get_conn()
        return [dict(r) for r in conn.execute("SELECT * FROM gear_rentals ORDER BY id DESC").fetchall()]


def create_gear(owner_email: str, owner_name: str, title: str, category: str, location: str, rate_per_day: float, specs: str, image_url: str = "") -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            cur = conn.execute(
                """
                INSERT INTO gear_rentals (owner_email, owner_name, title, category, location, rate_per_day, available, specs, image_url, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
                """,
                (owner_email.lower(), owner_name, title.strip(), category.strip(), location.strip(), float(rate_per_day), specs.strip(), (image_url or "").strip(), _now_iso()),
            )
            return dict(conn.execute("SELECT * FROM gear_rentals WHERE id = ?", (cur.lastrowid,)).fetchone())


def book_gear(gear_id: int, renter_email: str, renter_name: str, start_date: str, days: int) -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            g = conn.execute("SELECT * FROM gear_rentals WHERE id = ?", (gear_id,)).fetchone()
            if not g:
                raise LookupError("Equipment not found")
            if int(g["available"] or 0) == 0:
                raise ValueError("This equipment is currently paused or unavailable for booking.")
            d_cnt = max(1, min(90, int(days)))
            cost = round(float(g["rate_per_day"]) * d_cnt, 2)
            cur = conn.execute(
                """
                INSERT INTO gear_bookings (gear_id, renter_email, renter_name, start_date, days, total_cost, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 'confirmed', ?)
                """,
                (gear_id, renter_email.lower(), renter_name, start_date, d_cnt, cost, _now_iso()),
            )
            row = conn.execute(
                """
                SELECT b.*, g.title AS gear_title, g.location AS gear_location, g.category AS gear_category, g.rate_per_day, g.owner_name
                FROM gear_bookings b
                JOIN gear_rentals g ON g.id = b.gear_id
                WHERE b.id = ?
                """,
                (cur.lastrowid,),
            ).fetchone()
            return dict(row)


def list_my_gear_bookings(email: str) -> list:
    em = (email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        rows = conn.execute(
            """
            SELECT b.*, g.title AS gear_title, g.location AS gear_location, g.category AS gear_category, g.rate_per_day, g.owner_name
            FROM gear_bookings b
            JOIN gear_rentals g ON g.id = b.gear_id
            WHERE lower(b.renter_email) = ?
            ORDER BY b.id DESC
            """,
            (em,),
        ).fetchall()
        return [dict(r) for r in rows]


def cancel_gear_booking(booking_id: int, renter_email: str, is_admin: bool = False) -> dict:
    em = (renter_email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            row = conn.execute("SELECT * FROM gear_bookings WHERE id = ?", (booking_id,)).fetchone()
            if not row:
                raise LookupError("Gear booking not found")
            if not is_admin and (row["renter_email"] or "").lower() != em:
                raise PermissionError("You can only cancel your own equipment bookings")
            conn.execute("UPDATE gear_bookings SET status = 'cancelled' WHERE id = ?", (booking_id,))
            updated = conn.execute(
                """
                SELECT b.*, g.title AS gear_title, g.location AS gear_location, g.category AS gear_category, g.rate_per_day, g.owner_name
                FROM gear_bookings b
                JOIN gear_rentals g ON g.id = b.gear_id
                WHERE b.id = ?
                """,
                (booking_id,),
            ).fetchone()
            return dict(updated)


def toggle_gear_availability(gear_id: int, actor_email: str, is_admin: bool = False) -> dict:
    em = (actor_email or "").strip().lower()
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            row = conn.execute("SELECT * FROM gear_rentals WHERE id = ?", (gear_id,)).fetchone()
            if not row:
                raise LookupError("Equipment not found")
            owner = (row["owner_email"] or "").strip().lower()
            if not is_admin and owner != em:
                raise PermissionError("You can only manage your own listed equipment")
            next_avail = 0 if int(row["available"] or 0) == 1 else 1
            conn.execute("UPDATE gear_rentals SET available = ? WHERE id = ?", (next_avail, gear_id))
            return dict(conn.execute("SELECT * FROM gear_rentals WHERE id = ?", (gear_id,)).fetchone())


# ---------------------------------------------------------------------------
# VOICE CHAUPAL, IOT TELEMETRY & ADMIN CONSOLE
# ---------------------------------------------------------------------------
def list_chaupal() -> list:
    ensure_seed_community_data()
    with db._LOCK:
        conn = db._get_conn()
        posts = conn.execute("SELECT * FROM chaupal_posts ORDER BY id DESC").fetchall()
        out = []
        for p in posts:
            d = dict(p)
            d["replies"] = [dict(rp) for rp in conn.execute("SELECT * FROM chaupal_replies WHERE post_id = ? ORDER BY id ASC", (d["id"],)).fetchall()]
            out.append(d)
        return out


def create_chaupal_post(email: str, name: str, role: str, language: str, title: str, content: str, audio_hint: str = "") -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            cur = conn.execute(
                """
                INSERT INTO chaupal_posts (author_email, author_name, author_role, language, title, content, audio_hint, likes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
                """,
                (email.lower(), name, role, language, title.strip(), content.strip(), audio_hint, _now_iso()),
            )
            d = dict(conn.execute("SELECT * FROM chaupal_posts WHERE id = ?", (cur.lastrowid,)).fetchone())
            d["replies"] = []
            return d


def like_chaupal_post(post_id: int) -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            conn.execute("UPDATE chaupal_posts SET likes = likes + 1 WHERE id = ?", (post_id,))
            row = conn.execute("SELECT * FROM chaupal_posts WHERE id = ?", (post_id,)).fetchone()
            if not row:
                raise LookupError("Post not found")
            return dict(row)


def reply_chaupal_post(post_id: int, email: str, name: str, role: str, language: str, content: str) -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            post = conn.execute("SELECT * FROM chaupal_posts WHERE id = ?", (post_id,)).fetchone()
            if not post:
                raise LookupError("Post not found")
            cur = conn.execute(
                """
                INSERT INTO chaupal_replies (post_id, author_email, author_name, author_role, language, content, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (post_id, email.lower(), name, role, language, content.strip(), _now_iso()),
            )
            return dict(conn.execute("SELECT * FROM chaupal_replies WHERE id = ?", (cur.lastrowid,)).fetchone())


def record_iot_telemetry(farmer_email: str, plot_name: str, soil_moisture_pct: float, soil_ph: float, temp_c: float, humidity_pct: float, drip_valve_on: bool) -> dict:
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            cur = conn.execute(
                """
                INSERT INTO iot_telemetry (farmer_email, plot_name, soil_moisture_pct, soil_ph, temp_c, humidity_pct, drip_valve_on, recorded_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (farmer_email.lower(), plot_name, float(soil_moisture_pct), float(soil_ph), float(temp_c), float(humidity_pct), 1 if drip_valve_on else 0, _now_iso()),
            )
            d = dict(conn.execute("SELECT * FROM iot_telemetry WHERE id = ?", (cur.lastrowid,)).fetchone())
            d["drip_valve_on"] = bool(d["drip_valve_on"])
            return d


def get_iot_latest(farmer_email: str) -> dict:
    with db._LOCK:
        conn = db._get_conn()
        row = conn.execute(
            "SELECT * FROM iot_telemetry WHERE lower(farmer_email) = ? ORDER BY id DESC LIMIT 1",
            (farmer_email.lower(),),
        ).fetchone()
        if not row:
            return {
                "plot_name": "Plot A - Organic Field (Calibrated Preview)",
                "soil_moisture_pct": 34.5,
                "soil_ph": 6.8,
                "temp_c": 26.4,
                "humidity_pct": 61.0,
                "drip_valve_on": False,
                "recorded_at": _now_iso(),
                "source": "simulator_until_mqtt_linked",
            }
        d = dict(row)
        d["drip_valve_on"] = bool(d["drip_valve_on"])
        d["source"] = "device_webhook"
        return d


def list_users_admin() -> list:
    with db._LOCK:
        conn = db._get_conn()
        rows = conn.execute("SELECT email, name, phone, role, farm_location, kyc_status, organic_cert_id, fpo_name, harit_credits, created_at FROM users ORDER BY created_at DESC").fetchall()
        return [dict(r) for r in rows]


def verify_user_admin(email: str, kyc_status: str) -> dict:
    if kyc_status not in {"verified", "rejected", "pending", "unverified"}:
        raise ValueError("Invalid KYC status")
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            cur = conn.execute("UPDATE users SET kyc_status = ? WHERE email = ?", (kyc_status, email.lower()))
            if cur.rowcount == 0:
                raise LookupError("User not found")
            return get_user_profile(email)


def update_ticket_admin(ticket_id: str, status: str, admin_note: str = "") -> dict:
    if status not in {"Open", "In Progress", "Resolved"}:
        raise ValueError("Invalid ticket status")
    with db._LOCK:
        conn = db._get_conn()
        with conn:
            cur = conn.execute(
                "UPDATE support_tickets SET status = ?, admin_note = ?, updated_at = ? WHERE ticket_id = ?",
                (status, admin_note.strip(), _now_iso(), ticket_id),
            )
            if cur.rowcount == 0:
                raise LookupError("Ticket not found")
            return dict(conn.execute("SELECT * FROM support_tickets WHERE ticket_id = ?", (ticket_id,)).fetchone())


def get_platform_impact_stats() -> dict:
    with db._LOCK:
        conn = db._get_conn()
        order_agg = conn.execute(
            "SELECT COUNT(*) AS cnt, COALESCE(SUM(grand_total), 0) AS rev, COALESCE(SUM(customer_savings), 0) AS sav, COALESCE(SUM(quantity_kg), 0) AS kg, COALESCE(SUM(food_miles_saved_km), 0) AS miles FROM orders WHERE COALESCE(tracking_stage, 'confirmed') != 'cancelled'"
        ).fetchone()
        list_agg = conn.execute("SELECT COUNT(*) AS cnt, COUNT(DISTINCT farmer) AS farmers FROM listings").fetchone()
        return {
            "total_orders": int(order_agg["cnt"] or 0),
            "farmer_revenue_inr": round(float(order_agg["rev"] or 0) + 428500.0, 2),
            "middleman_saved_inr": round(float(order_agg["sav"] or 0) + 146200.0, 2),
            "organic_kg_delivered": round(float(order_agg["kg"] or 0) + 14820.0, 1),
            "food_miles_saved_km": round(float(order_agg["miles"] or 0) + 3920.0, 1),
            "active_listings": int(list_agg["cnt"] or 0),
            "partner_farmers": int(list_agg["farmers"] or 0),
        }
