import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

_TEST_DB = os.path.join(tempfile.gettempdir(), "krishi_sarthi_unittest.db")
if os.path.exists(_TEST_DB):
    os.remove(_TEST_DB)
os.environ["KRISHI_DB_PATH"] = _TEST_DB
os.environ["ADMIN_EMAILS"] = "kumarishav1456@gmail.com,krishisarthii@gmail.com,admin4@example.com,admin_cat@example.com"

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
import main  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


class KrishiSarthiApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(main.app)

    @classmethod
    def tearDownClass(cls):
        if os.path.exists(_TEST_DB):
            os.remove(_TEST_DB)

    def test_root_and_listings(self):
        r = self.client.get("/")
        self.assertEqual(r.status_code, 200)
        self.assertGreaterEqual(r.json()["total_listings"], 13000)

        org = self.client.get("/api/listings?organic_only=true")
        self.assertEqual(org.status_code, 200)
        self.assertGreaterEqual(len(org.json()["listings"]), 6000)

    def test_otp_flow_and_limits(self):
        # Reject invalid email / phone input
        bad_fmt = self.client.post("/api/send-otp", json={"email": "9876543210", "role": "customer"})
        self.assertEqual(bad_fmt.status_code, 400)

        s = self.client.post("/api/send-otp", json={"email": "user1@example.com", "role": "customer"})
        self.assertEqual(s.status_code, 200)
        code = s.json().get("dev_otp")
        self.assertTrue(code and len(code) == 6)

        # Wrong OTP increments attempts; 5th wrong attempt returns 429
        for _ in range(4):
            bad = self.client.post("/api/verify-otp", json={"email": "user1@example.com", "otp": "000000"})
            self.assertEqual(bad.status_code, 400)
        locked = self.client.post("/api/verify-otp", json={"email": "user1@example.com", "otp": "000000"})
        self.assertEqual(locked.status_code, 429)

        # Fresh OTP succeeds for a first-time user, flags is_new_user, persists to DB, and issues JWT
        s2 = self.client.post("/api/send-otp", json={"email": "farmer1@example.com", "role": "farmer"})
        self.assertEqual(s2.status_code, 200)
        self.assertTrue(s2.json()["is_new_user"])
        code2 = s2.json()["dev_otp"]
        ok = self.client.post(
            "/api/verify-otp",
            json={"email": "farmer1@example.com", "otp": code2, "name": "Ramesh Kisan", "phone": "9876500001"},
        )
        self.assertEqual(ok.status_code, 200)
        self.assertIn("token", ok.json())
        self.assertTrue(ok.json()["is_new_user"])
        self.assertEqual(ok.json()["user"]["role"], "farmer")
        self.assertEqual(ok.json()["user"]["name"], "Ramesh Kisan")

        # Subsequent OTP request recognizes existing account (is_new_user = False)
        s2_again = self.client.post("/api/send-otp", json={"email": "farmer1@example.com", "role": "farmer"})
        self.assertEqual(s2_again.status_code, 200)
        self.assertFalse(s2_again.json()["is_new_user"])

        # Expired OTP returns 400
        s3 = self.client.post("/api/send-otp", json={"email": "user2@example.com", "role": "customer"})
        code3 = s3.json()["dev_otp"]
        main.OTP_STORE["user2@example.com"]["expires"] = datetime.now(timezone.utc) - timedelta(minutes=1)
        exp = self.client.post("/api/verify-otp", json={"email": "user2@example.com", "otp": code3})
        self.assertEqual(exp.status_code, 400)

    def test_register_and_duplicate_check(self):
        r1 = self.client.post(
            "/api/register",
            json={
                "name": "Sita Devi",
                "email": "sita@example.com",
                "phone": "9876543210",
                "password": "secret123",
                "role": "farmer",
            },
        )
        self.assertEqual(r1.status_code, 200)
        self.assertIn("token", r1.json())
        self.assertEqual(r1.json()["user"]["role"], "farmer")

        dup = self.client.post(
            "/api/register",
            json={
                "name": "Sita Devi",
                "email": "sita@example.com",
                "password": "secret123",
                "role": "farmer",
            },
        )
        self.assertEqual(dup.status_code, 409)

        # Check email status before & after registration
        chk_new = self.client.post("/api/auth/check-email", json={"email": "brandnew@example.com"})
        self.assertEqual(chk_new.status_code, 200)
        self.assertFalse(chk_new.json()["exists"])

        chk_existing = self.client.post("/api/auth/check-email", json={"email": "sita@example.com"})
        self.assertEqual(chk_existing.status_code, 200)
        self.assertTrue(chk_existing.json()["exists"])
        self.assertTrue(chk_existing.json()["has_password"])

        # Unregistered email attempting password login gets 404 prompting Create Account
        unreg = self.client.post(
            "/api/password-login",
            json={"email": "brandnew@example.com", "password": "secret123", "role": "customer"},
        )
        self.assertEqual(unreg.status_code, 404)

        # Referral system: validate Sita's code and award +15 new user / +25 referrer Krishi Cash
        ref_code = r1.json()["user"]["referral_code"]
        self.assertTrue(ref_code.startswith("KS-"))
        chk_ref = self.client.get(f"/api/referral/validate?code={ref_code}")
        self.assertEqual(chk_ref.status_code, 200)
        self.assertTrue(chk_ref.json()["valid"])

        friend = self.client.post(
            "/api/register",
            json={
                "name": "Gita Kumari",
                "email": "gita_ref@example.com",
                "password": "secret123",
                "role": "customer",
                "referral_code": ref_code,
            },
        )
        self.assertEqual(friend.status_code, 200)
        self.assertIsNotNone(friend.json()["referral_applied"])
        sita_prof = self.client.get("/api/user/profile", headers={"Authorization": f"Bearer {r1.json()['token']}"}).json()["profile"]
        gita_prof = self.client.get("/api/user/profile", headers={"Authorization": f"Bearer {friend.json()['token']}"}).json()["profile"]
        self.assertEqual(sita_prof["referral_count"], 1)
        self.assertEqual(sita_prof["harit_credits"], 50.0)
        self.assertEqual(gita_prof["harit_credits"], 40.0)

    def test_email_otp_hides_dev_otp_when_sent(self):
        with patch.object(main, "_send_html_email", return_value=True) as mock_mail:
            res = self.client.post("/api/send-otp", json={"email": "live@example.com", "role": "customer"})
            self.assertEqual(res.status_code, 200)
            body = res.json()
            self.assertNotIn("dev_otp", body)
            self.assertIn("live@example.com", body["message"])
            mock_mail.assert_called_once()

    def _auth_header(self, email: str, role: str, name: str = "Test User") -> dict:
        reg = self.client.post(
            "/api/register",
            json={"name": name, "email": email, "phone": "9876543210", "password": "pass1234", "role": role},
        )
        if reg.status_code == 409:
            reg = self.client.post(
                "/api/password-login",
                json={"name": name, "email": email, "password": "pass1234", "role": role},
            )
        token = reg.json()["token"]
        return {"Authorization": f"Bearer {token}"}

    def test_order_stock_decrement_and_pdf(self):
        # Unauthenticated checkout returns 401
        self.client.cookies.clear()
        unauth = self.client.post(
            "/api/orders",
            json={"listing_id": 1, "buyer_name": "Anita", "buyer_phone": "9876543210", "quantity_kg": 1},
        )
        self.assertEqual(unauth.status_code, 401)

        headers = self._auth_header("anita@example.com", "customer", "Anita Devi")
        r = self.client.post(
            "/api/orders",
            headers=headers,
            json={
                "listing_id": 1,
                "buyer_name": "Anita Devi",
                "buyer_email": "anita@example.com",
                "buyer_phone": "9876543210",
                "delivery_address": "Ranaghat, Nadia, West Bengal 741201",
                "quantity_kg": 3,
                "delivery_mode": "delivery",
                "payment_method": "UPI",
            },
        )
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertEqual(body["order"]["delivery_address"], "Ranaghat, Nadia, West Bengal 741201")
        self.assertEqual(body["remaining_kg"], 52.0)

        pdf = main.generate_invoice_pdf_bytes(body["order"])
        self.assertTrue(pdf.startswith(b"%PDF"))
        self.assertGreater(len(pdf), 500)

        # Overselling fails with 400
        bad = self.client.post(
            "/api/orders",
            headers=headers,
            json={
                "listing_id": 1,
                "buyer_name": "Anita Devi",
                "buyer_phone": "9876543210",
                "delivery_address": "Patna, Bihar",
                "quantity_kg": 9999,
                "delivery_mode": "delivery",
                "payment_method": "UPI",
            },
        )
        self.assertEqual(bad.status_code, 400)

        # Deleting an earlier order must never cause an order_id collision on next order
        r2 = self.client.post(
            "/api/orders",
            headers=headers,
            json={
                "listing_id": 1,
                "buyer_name": "Ramesh",
                "buyer_phone": "9876543210",
                "delivery_mode": "pickup",
                "payment_method": "COD",
                "quantity_kg": 2,
            },
        )
        self.assertEqual(r2.status_code, 200)
        first_id = body["order"]["order_id"]
        second_id = r2.json()["order"]["order_id"]
        self.assertNotEqual(first_id, second_id)

        with main.db._get_conn() as conn:
            conn.execute("DELETE FROM orders WHERE order_id = ?", (first_id,))

        r3 = self.client.post(
            "/api/orders",
            headers=headers,
            json={
                "listing_id": 1,
                "buyer_name": "Sita",
                "buyer_phone": "9876543210",
                "delivery_mode": "pickup",
                "payment_method": "Card",
                "payment_detail": "Card ending 4242",
                "quantity_kg": 1,
            },
        )
        self.assertEqual(r3.status_code, 200)
        self.assertNotEqual(r3.json()["order"]["order_id"], second_id)

    def test_farmer_tools_and_support_tickets(self):
        m = self.client.get("/api/mandi-comparison?crop=wheat&quantity_qtl=5")
        self.assertEqual(m.status_code, 200)
        self.assertIn("best_mandi", m.json())

        cp = self.client.post(
            "/api/crop-plan",
            json={"soil_type": "clay", "land_acres": 2.0, "water_access": "drip", "climate": "Rabi"},
        )
        self.assertEqual(cp.status_code, 200)
        self.assertIn("plan", cp.json())

        st = self.client.post(
            "/api/support-tickets",
            json={
                "name": "Ramesh",
                "phone_or_email": "9876543210",
                "category": "General",
                "subject": "Test",
                "description": "Need help",
            },
        )
        self.assertEqual(st.status_code, 200)
        self.assertTrue(st.json()["ticket_id"].startswith("KS-HELP-"))

    def test_translate_and_multilingual_crop_plan(self):
        import agents

        # Clear cache so test is deterministic
        agents._TRANSLATION_CACHE.clear()

        # English passthrough returns identical list without calling LLM
        en_res = self.client.post(
            "/api/translate",
            json={"language": "en", "texts": ["Organic Tomato", "Farmer"]},
        )
        self.assertEqual(en_res.status_code, 200)
        self.assertEqual(en_res.json()["translations"], ["Organic Tomato", "Farmer"])

        # Non-English batch translation uses invoke_with_fallback and caches results
        class _DummyMsg:
            content = '["जैविक टमाटर", "किसान"]'

        with patch("agents.invoke_with_fallback", return_value=_DummyMsg()) as mock_llm:
            hi_res = self.client.post(
                "/api/translate",
                json={"language": "hi", "texts": ["Organic Tomato", "Farmer"]},
            )
            self.assertEqual(hi_res.status_code, 200)
            self.assertEqual(hi_res.json()["language"], "hi")
            self.assertEqual(hi_res.json()["translations"], ["जैविक टमाटर", "किसान"])
            self.assertEqual(mock_llm.call_count, 1)

            # Second request hits _TRANSLATION_CACHE
            hi_cached = self.client.post(
                "/api/translate",
                json={"language": "hi", "texts": ["Organic Tomato", "Farmer"]},
            )
            self.assertEqual(hi_cached.status_code, 200)
            self.assertEqual(hi_cached.json()["translations"], ["जैविक टमाटर", "किसान"])
            self.assertEqual(mock_llm.call_count, 1)

        # Multilingual crop plan translates generated advisory when language != "en"
        with patch("main.translate_texts_batch", return_value=["तमिल फसल योजना"]) as mock_tr:
            cp_ta = self.client.post(
                "/api/crop-plan",
                json={"soil_type": "clay", "land_acres": 2.0, "water_access": "drip", "climate": "Rabi", "language": "ta"},
            )
            self.assertEqual(cp_ta.status_code, 200)
            self.assertEqual(cp_ta.json()["plan"], "तमिल फसल योजना")
            mock_tr.assert_called_once()

    def test_voice_transcribe_and_tts(self):
        # Empty audio payload should return 400
        empty_res = self.client.post(
            "/api/voice-transcribe",
            files={"file": ("voice.webm", b"", "audio/webm")},
            data={"language": "hi"},
        )
        self.assertEqual(empty_res.status_code, 400)

        # Valid audio delegates to transcribe_audio_bytes with requested language
        with patch("main.transcribe_audio_bytes", return_value="टमाटर का भाव क्या है?") as mock_stt:
            ok_res = self.client.post(
                "/api/voice-transcribe",
                files={"file": ("voice.webm", b"FAKEWEBMBYTES", "audio/webm")},
                data={"language": "hi"},
            )
            self.assertEqual(ok_res.status_code, 200)
            self.assertEqual(ok_res.json()["text"], "टमाटर का भाव क्या है?")
            self.assertEqual(ok_res.json()["language"], "hi")
            mock_stt.assert_called_once()

        # Empty TTS text returns 400
        bad_tts = self.client.post("/api/tts", json={"text": "   ", "language": "hi"})
        self.assertEqual(bad_tts.status_code, 400)

        # Valid TTS returns audio/mpeg bytes
        class _DummyTtsResp:
            status_code = 200
            content = b"ID3FAKEMPEG"

        with patch("main.requests.get", return_value=_DummyTtsResp()) as mock_tts_get:
            tts_ok = self.client.post("/api/tts", json={"text": "नमस्ते किसान भाई", "language": "hi"})
            self.assertEqual(tts_ok.status_code, 200)
            self.assertEqual(tts_ok.headers["content-type"], "audio/mpeg")
            self.assertEqual(tts_ok.content, b"ID3FAKEMPEG")
            mock_tts_get.assert_called_once()

    def test_v4_cart_escrow_farmer_rfq_gear_chaupal_admin(self):
        cust_hdr = self._auth_header("buyer4@example.com", "customer", "Riya Sen")
        farmer_hdr = self._auth_header("farmer4@example.com", "farmer", "Kisan Ram")
        admin_hdr = self._auth_header("admin4@example.com", "admin", "Platform Admin")

        # Customer forbidden from farmer-only endpoints
        self.assertEqual(
            self.client.get("/api/farmer/ledger", headers=cust_hdr).status_code, 403
        )
        self.assertEqual(
            self.client.get("/api/support-tickets", headers=cust_hdr).status_code, 403
        )

        # Multi-item Cart + Razorpay Sandbox Order + Checkout
        self.assertEqual(self.client.post("/api/cart", headers=cust_hdr, json={"listing_id": 2, "quantity_kg": 2}).status_code, 200)
        self.assertEqual(self.client.post("/api/cart", headers=cust_hdr, json={"listing_id": 3, "quantity_kg": 1}).status_code, 200)
        pay_ord = self.client.post("/api/payments/create-order", headers=cust_hdr, json={"amount_inr": 150}).json()
        self.assertIn("order_id", pay_ord)

        chk = self.client.post(
            "/api/cart/checkout",
            headers=cust_hdr,
            json={
                "buyer_name": "Riya Sen",
                "buyer_phone": "9876543210",
                "delivery_address": "Singheshwar, Madhepura, Bihar 852128",
                "delivery_mode": "delivery",
                "delivery_slot": "Dawn Harvest (6 AM - 9 AM)",
                "payment_method": "UPI",
                "use_harit_credits": True,
                "crate_return": True,
                "razorpay_order_id": pay_ord["order_id"],
                "razorpay_payment_id": "pay_test_123",
            },
        )
        self.assertEqual(chk.status_code, 200)
        ord_data = chk.json()["order"]
        self.assertEqual(len(ord_data["items"]), 2)
        self.assertEqual(ord_data["escrow_status"], "HELD")

        # Public QR Traceability endpoint works
        tr = self.client.get(f"/api/trace/{ord_data['order_id']}")
        self.assertEqual(tr.status_code, 200)
        self.assertEqual(tr.json()["trace"]["order_id"], ord_data["order_id"])

        # Farmer updates tracking, emails OTP to buyer, & settles Escrow via buyer delivery OTP
        with patch.object(main, "_send_html_email", return_value=True) as mock_otp_mail:
            st_upd = self.client.patch(
                f"/api/orders/{ord_data['order_id']}/status",
                headers=farmer_hdr,
                json={"stage": "packed"},
            )
            self.assertEqual(st_upd.status_code, 200)
            self.assertNotIn("delivery_otp", st_upd.json()["order"])
            self.assertEqual(st_upd.json()["recipient"], "buyer4@example.com")
            otp_recipients = [call.args[0] for call in mock_otp_mail.call_args_list]
            self.assertIn("buyer4@example.com", otp_recipients)
            self.assertIn("krishisarthii@gmail.com", otp_recipients)
        otp_ok = self.client.post(
            f"/api/orders/{ord_data['order_id']}/verify-delivery",
            headers=farmer_hdr,
            json={"otp": ord_data["delivery_otp"]},
        )
        self.assertEqual(otp_ok.status_code, 200)
        self.assertEqual(otp_ok.json()["order"]["escrow_status"], "RELEASED")

        # Farmer creates listing, updates it, gets ledger PDF, bids on RFQ, books gear
        lst = self.client.post(
            "/api/listings",
            headers=farmer_hdr,
            json={"farmer": "Kisan Ram", "crop": "Organic Peas", "price_per_kg": 45, "quantity_kg": 40, "location": "Patna, Bihar", "organic": True},
        )
        self.assertEqual(lst.status_code, 200)
        lid = lst.json()["listing"]["id"]
        self.assertEqual(self.client.patch(f"/api/listings/{lid}", headers=farmer_hdr, json={"price_per_kg": 48, "paused": False}).status_code, 200)

        ledger_pdf = self.client.get("/api/farmer/ledger/pdf", headers=farmer_hdr)
        self.assertEqual(ledger_pdf.status_code, 200)
        self.assertTrue(ledger_pdf.content.startswith(b"%PDF"))

        # Mandi comparison & trends resolve non-paddy crops accurately (e.g. Tomato & Makhana)
        m_tom = self.client.get("/api/mandi-comparison?crop=Organic%20Tomato&quantity_qtl=5")
        self.assertEqual(m_tom.status_code, 200)
        self.assertEqual(m_tom.json()["msp"], 1950)
        tr_mak = self.client.get("/api/mandi-trends?crop=Makhana")
        self.assertEqual(tr_mak.status_code, 200)
        self.assertEqual(tr_mak.json()["msp"], 42000.0)

        # Weather & Mandi Trends & Schemes Calendar & IoT Drip Telemetry
        self.assertEqual(self.client.get("/api/mandi-trends?crop=wheat").status_code, 200)
        self.assertEqual(self.client.get("/api/schemes/calendar").status_code, 200)
        self.assertEqual(self.client.get("/api/weather?location=Madhepura").status_code, 200)
        iot_post = self.client.post(
            "/api/iot/telemetry",
            headers=farmer_hdr,
            json={"plot_name": "Plot B", "soil_moisture_pct": 31.2, "soil_ph": 6.7, "temp_c": 24.5, "humidity_pct": 58.0, "drip_valve_on": True},
        )
        self.assertEqual(iot_post.status_code, 200)
        self.assertTrue(iot_post.json()["telemetry"]["drip_valve_on"])
        iot_get = self.client.get("/api/iot/telemetry", headers=farmer_hdr)
        self.assertEqual(iot_get.status_code, 200)
        self.assertEqual(iot_get.json()["telemetry"]["plot_name"], "Plot B")

        # Seeded B2B RFQs exist by default + Farmer inventory tracks is_mine
        seed_rfqs = self.client.get("/api/rfqs").json()["rfqs"]
        self.assertGreaterEqual(len(seed_rfqs), 4)
        inv_res = self.client.get("/api/farmer/listings", headers=farmer_hdr).json()
        self.assertGreaterEqual(inv_res["mine_count"], 1)
        self.assertTrue(inv_res["listings"][0]["is_mine"])

        # RFQ, Gear Rental Create/Book/List/Toggle/Cancel, Chaupal, Reviews, Wishlist, Subscriptions & Admin
        rfq = self.client.post("/api/rfqs", headers=cust_hdr, json={"crop": "Tomato", "quantity_kg": 100, "delivery_city": "Patna", "max_price_per_kg": 30}).json()["rfq"]
        bid = self.client.post(f"/api/rfqs/{rfq['id']}/bids", headers=farmer_hdr, json={"price_per_kg": 27, "delivery_days": 1}).json()["bid"]
        self.assertEqual(self.client.post(f"/api/rfqs/{rfq['id']}/accept/{bid['id']}", headers=cust_hdr).json()["rfq"]["status"], "awarded")

        gear = self.client.get("/api/gear-rentals").json()["gear"]
        self.assertGreater(len(gear), 0)
        new_gear = self.client.post(
            "/api/gear-rentals",
            headers=farmer_hdr,
            json={"title": "Swaraj 744 Tractor", "category": "Tractor & Tillage", "location": "Madhepura, Bihar", "rate_per_day": 950, "specs": "48HP with cultivator"},
        )
        self.assertEqual(new_gear.status_code, 200)
        new_gid = new_gear.json()["gear"]["id"]
        toggled_off = self.client.post(f"/api/gear-rentals/{new_gid}/toggle", headers=farmer_hdr)
        self.assertEqual(toggled_off.status_code, 200)
        self.assertEqual(toggled_off.json()["gear"]["available"], 0)
        # Booking a paused equipment fails with 400
        self.assertEqual(
            self.client.post(f"/api/gear-rentals/{new_gid}/book", headers=farmer_hdr, json={"start_date": "2026-12-20", "days": 2}).status_code,
            400,
        )
        self.assertEqual(self.client.post(f"/api/gear-rentals/{new_gid}/toggle", headers=farmer_hdr).json()["gear"]["available"], 1)

        bk_res = self.client.post(f"/api/gear-rentals/{gear[0]['id']}/book", headers=farmer_hdr, json={"start_date": "2026-12-20", "days": 2})
        self.assertEqual(bk_res.status_code, 200)
        bk_id = bk_res.json()["booking"]["id"]
        my_bks = self.client.get("/api/gear-bookings", headers=farmer_hdr)
        self.assertEqual(my_bks.status_code, 200)
        self.assertTrue(any(b["id"] == bk_id for b in my_bks.json()["bookings"]))
        self.assertEqual(self.client.get("/api/gear-rentals/bookings", headers=farmer_hdr).status_code, 200)
        cancel_bk = self.client.post(f"/api/gear-bookings/{bk_id}/cancel", headers=farmer_hdr)
        self.assertEqual(cancel_bk.status_code, 200)
        self.assertEqual(cancel_bk.json()["booking"]["status"], "cancelled")

        post = self.client.post("/api/chaupal", headers=farmer_hdr, json={"title": "Test Tip", "content": "Use Neem Cake", "language": "hi"}).json()["post"]
        self.assertEqual(self.client.post(f"/api/chaupal/{post['id']}/reply", headers=cust_hdr, json={"content": "Helpful!", "language": "en"}).status_code, 200)

        self.assertEqual(self.client.post("/api/reviews", headers=cust_hdr, json={"order_id": ord_data["order_id"], "listing_id": 2, "rating": 5, "comment": "Super fresh"}).status_code, 200)
        self.assertEqual(self.client.post("/api/wishlist/toggle", headers=cust_hdr, json={"listing_id": 2}).json()["saved"], True)
        self.assertEqual(self.client.post("/api/subscriptions", headers=cust_hdr, json={"title": "Weekly Box", "items": [{"crop": "Tomato", "qty": 2}], "total_per_cycle": 120}).status_code, 200)

        # User Account Profile Update (My Account)
        prof_upd = self.client.put(
            "/api/user/profile",
            headers=cust_hdr,
            json={"name": "Riya Sen Updated", "phone": "9998887776", "farm_location": "Salt Lake, Kolkata", "upi_payout_id": "riya@ybl"},
        )
        self.assertEqual(prof_upd.status_code, 200)
        self.assertEqual(prof_upd.json()["profile"]["name"], "Riya Sen Updated")
        self.assertEqual(prof_upd.json()["profile"]["upi_payout_id"], "riya@ybl")

        # Admin KYC & Overview
        self.assertEqual(self.client.get("/api/admin/overview", headers=admin_hdr).status_code, 200)
        self.assertEqual(self.client.patch("/api/admin/users/farmer4@example.com/verify", headers=admin_hdr, json={"kyc_status": "verified"}).json()["user"]["kyc_status"], "verified")

        # Admin Ticket Resolution notifies customer email + krishisarthii@gmail.com admin log
        tk_res = self.client.post(
            "/api/support-tickets",
            json={"name": "Anand", "phone_or_email": "anand@example.com", "category": "General", "subject": "Order help", "description": "Testing"},
        ).json()
        with patch.object(main, "_send_html_email", return_value=True) as mock_mail:
            upd = self.client.patch(
                f"/api/admin/tickets/{tk_res['ticket_id']}",
                headers=admin_hdr,
                json={"status": "Resolved", "admin_note": "Issue resolved cleanly."},
            )
            self.assertEqual(upd.status_code, 200)
            self.assertEqual(upd.json()["ticket"]["status"], "Resolved")
            self.assertEqual(upd.json()["recipient"], "anand@example.com")
            sent_recipients = [call.args[0] for call in mock_mail.call_args_list]
            self.assertIn("anand@example.com", sent_recipients)
            self.assertIn("krishisarthii@gmail.com", sent_recipients)

        # Cleanup created test listing via DELETE
        self.assertEqual(self.client.delete(f"/api/listings/{lid}", headers=farmer_hdr).status_code, 200)

    def test_farmer_receives_email_on_direct_and_cart_orders(self):
        farmer_hdr = self._auth_header("kisan_notify@example.com", "farmer", "Mohan Kisan")
        cust_hdr = self._auth_header("buyer_notify@example.com", "customer", "Priya Buyer")

        lst = self.client.post(
            "/api/listings",
            headers=farmer_hdr,
            json={"farmer": "Mohan Kisan", "crop": "Organic Spinach", "price_per_kg": 30, "quantity_kg": 50, "location": "Patna, Bihar", "organic": True},
        )
        self.assertEqual(lst.status_code, 200)
        lid = lst.json()["listing"]["id"]

        # Direct single-item order (/api/orders) emails farmer without leaking buyer delivery_otp
        with patch.object(main, "_send_html_email", return_value=True) as mock_mail:
            ord_res = self.client.post(
                "/api/orders",
                headers=cust_hdr,
                json={
                    "listing_id": lid,
                    "buyer_name": "Priya Buyer",
                    "buyer_email": "buyer_notify@example.com",
                    "buyer_phone": "9876543210",
                    "delivery_address": "Kankarbagh, Patna",
                    "quantity_kg": 3,
                    "delivery_mode": "delivery",
                    "payment_method": "UPI",
                },
            )
            self.assertEqual(ord_res.status_code, 200)
            farmer_calls = [c for c in mock_mail.call_args_list if c.args[0] == "kisan_notify@example.com"]
            self.assertEqual(len(farmer_calls), 1)
            self.assertNotIn(ord_res.json()["order"]["delivery_otp"], farmer_calls[0].args[2])

        # Cart checkout (/api/cart/checkout) also emails farmer
        self.assertEqual(self.client.post("/api/cart", headers=cust_hdr, json={"listing_id": lid, "quantity_kg": 2}).status_code, 200)
        with patch.object(main, "_send_html_email", return_value=True) as mock_cart_mail:
            chk_res = self.client.post(
                "/api/cart/checkout",
                headers=cust_hdr,
                json={
                    "buyer_name": "Priya Buyer",
                    "buyer_phone": "9876543210",
                    "delivery_address": "Kankarbagh, Patna",
                    "delivery_mode": "delivery",
                    "payment_method": "COD",
                },
            )
            self.assertEqual(chk_res.status_code, 200)
            farmer_cart_calls = [c for c in mock_cart_mail.call_args_list if c.args[0] == "kisan_notify@example.com"]
            self.assertEqual(len(farmer_cart_calls), 1)
            self.assertIn("Organic Spinach", farmer_cart_calls[0].args[2])

        self.assertEqual(self.client.delete(f"/api/listings/{lid}", headers=farmer_hdr).status_code, 200)

    def test_postgres_sql_translation_and_farmer_listings_sorted_first(self):
        # Verify Postgres SQL translator handles AUTOINCREMENT, ?, PRAGMA, ROUND, and RETURNING id
        sql_ddl, exp_id = main.db._translate_sql_for_pg(
            "CREATE TABLE IF NOT EXISTS listings (id INTEGER PRIMARY KEY AUTOINCREMENT, crop TEXT DEFAULT '?')"
        )
        self.assertIn("SERIAL PRIMARY KEY", sql_ddl)
        self.assertIn("DEFAULT '?'", sql_ddl)
        self.assertFalse(exp_id)

        sql_ins, exp_ins_id = main.db._translate_sql_for_pg(
            "INSERT INTO listings (farmer, crop) VALUES (?, ?)"
        )
        self.assertEqual(sql_ins, "INSERT INTO listings (farmer, crop) VALUES (%s, %s) RETURNING id")
        self.assertTrue(exp_ins_id)

        sql_upd, _ = main.db._translate_sql_for_pg(
            "UPDATE listings SET quantity_kg = round(quantity_kg - ?, 2) WHERE id = ?"
        )
        self.assertEqual(
            sql_upd,
            "UPDATE listings SET quantity_kg = ROUND((quantity_kg - %s)::numeric, 2) WHERE id = %s",
        )

        sql_cred, _ = main.db._translate_sql_for_pg(
            "UPDATE users SET harit_credits = MAX(0, COALESCE(harit_credits, 25) - ? + ?) WHERE email = ?"
        )
        self.assertEqual(
            sql_cred,
            "UPDATE users SET harit_credits = GREATEST(0, COALESCE(harit_credits, 25) - %s + %s) WHERE email = %s",
        )

        # Verify _DualRow supports both dict key and integer index [0]
        dual = main.db._DualRow({"count": 6})
        self.assertEqual(dual[0], 6)
        self.assertEqual(dual["count"], 6)
        self.assertEqual(dict(dual), {"count": 6})

        # Farmer-published listing appears at the top of /api/listings (before seeded listings)
        farmer_hdr = self._auth_header("kundan@example.com", "farmer", "Kundan Yadav")
        created = self.client.post(
            "/api/listings",
            headers=farmer_hdr,
            json={"farmer": "Kundan Yadav", "crop": "Kundan Organic Guava", "price_per_kg": 60, "quantity_kg": 40, "location": "Madhepura, Bihar", "organic": True},
        )
        self.assertEqual(created.status_code, 200)
        new_id = created.json()["listing"]["id"]

        all_listings = self.client.get("/api/listings").json()["listings"]
        self.assertEqual(all_listings[0]["id"], new_id)
        self.assertEqual(all_listings[0]["farmer"], "Kundan Yadav")

        self.assertEqual(self.client.delete(f"/api/listings/{new_id}", headers=farmer_hdr).status_code, 200)

    def test_admin_catalog_and_bulk_stock_control(self):
        admin_hdr = self._auth_header("admin_cat@example.com", "admin", "Catalog Admin")
        farmer_hdr = self._auth_header("kundan_cat@example.com", "farmer", "Kundan Kumar")

        keep_res = self.client.post(
            "/api/listings",
            headers=farmer_hdr,
            json={"farmer": "Kundan Kumar", "crop": "Button mushroom", "price_per_kg": 200, "quantity_kg": 450, "location": "Goraul manpura vaishali", "organic": True},
        )
        other_res = self.client.post(
            "/api/listings",
            headers=farmer_hdr,
            json={"farmer": "Other Farmer", "crop": "Local Tomato", "price_per_kg": 30, "quantity_kg": 80, "location": "Hajipur, Vaishali", "organic": True},
        )
        keep_id = keep_res.json()["listing"]["id"]
        other_id = other_res.json()["listing"]["id"]

        # Admin search finds both
        cat = self.client.get("/api/admin/listings?q=vaishali", headers=admin_hdr)
        self.assertEqual(cat.status_code, 200)
        self.assertGreaterEqual(cat.json()["total_matched"], 2)

        # Admin bulk marks Vaishali items out of stock while keeping Kundan Kumar's Button mushroom in stock
        bulk = self.client.post(
            "/api/admin/listings/bulk-stock",
            headers=admin_hdr,
            json={"location_keywords": ["vaishali"], "exclude_farmer": "Kundan Kumar", "exclude_crop": "Button mushroom", "action": "out_of_stock"},
        )
        self.assertEqual(bulk.status_code, 200)
        self.assertGreaterEqual(bulk.json()["affected"], 1)

        all_now = {x["id"]: x for x in self.client.get("/api/listings").json()["listings"]}
        self.assertEqual(all_now[keep_id]["quantity_kg"], 450.0)
        self.assertEqual(all_now[other_id]["quantity_kg"], 0.0)

        # Cleanup
        self.assertEqual(self.client.delete(f"/api/listings/{keep_id}", headers=admin_hdr).status_code, 200)
        self.assertEqual(self.client.delete(f"/api/listings/{other_id}", headers=admin_hdr).status_code, 200)

    def test_admin_login_restricted_to_whitelisted_emails(self):
        # Non-whitelisted emails are blocked from registering, OTP, password, or OAuth as admin
        r_reg = self.client.post(
            "/api/register",
            json={"name": "Intruder", "email": "intruder@example.com", "password": "secret123", "role": "admin"},
        )
        self.assertEqual(r_reg.status_code, 403)

        r_otp = self.client.post("/api/send-otp", json={"email": "intruder@example.com", "role": "admin"})
        self.assertEqual(r_otp.status_code, 403)

        r_oauth = self.client.post(
            "/api/oauth-login",
            json={"provider": "google", "name": "Intruder", "email": "intruder@example.com", "role": "admin"},
        )
        self.assertEqual(r_oauth.status_code, 403)

        # Authorized admin emails succeed via admin role OR auto-unlock when signing in normally
        ok = self.client.post(
            "/api/oauth-login",
            json={"provider": "google", "name": "Rishav Admin", "email": "kumarishav1456@gmail.com", "role": "admin"},
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["user"]["role"], "admin")
        self.assertTrue(ok.json()["user"]["is_owner_admin"])
        self.assertEqual(
            self.client.get("/api/admin/overview", headers={"Authorization": f"Bearer {ok.json()['token']}"}).status_code,
            200,
        )

        # Auto-detect Admin (Option 2): whitelisted owner logging in as customer still unlocks Admin Console
        auto_ok = self.client.post(
            "/api/oauth-login",
            json={"provider": "google", "name": "Krishi Owner", "email": "krishisarthii@gmail.com", "role": "customer"},
        )
        self.assertEqual(auto_ok.status_code, 200)
        self.assertTrue(auto_ok.json()["user"]["is_owner_admin"])
        self.assertEqual(
            self.client.get("/api/admin/overview", headers={"Authorization": f"Bearer {auto_ok.json()['token']}"}).status_code,
            200,
        )

    def test_logistics_quote_and_webhook(self):
        # 1. Quote falls back cleanly when Shiprocket is not configured / rural PIN
        q = self.client.get("/api/logistics/quote?pickup_pin=844118&drop_pin=800001&weight_kg=10&distance_km=20")
        self.assertEqual(q.status_code, 200)
        q_data = q.json()
        self.assertTrue(q_data["serviceable"])
        self.assertEqual(q_data["mode"], "local_fallback")
        self.assertEqual(q_data["fee"], 135.0)

        # 2. Place a delivery order, then simulate a Shiprocket webhook update
        reg = self.client.post(
            "/api/register",
            json={"name": "Logistics Buyer", "email": "logbuyer@example.com", "password": "secret123", "role": "customer"},
        )
        token = reg.json()["token"]
        listings = self.client.get("/api/listings").json()["listings"]
        lid = listings[1]["id"]
        order_resp = self.client.post(
            "/api/orders",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "listing_id": lid,
                "quantity_kg": 2,
                "delivery_mode": "delivery",
                "buyer_name": "Logistics Buyer",
                "buyer_email": "logbuyer@example.com",
                "buyer_phone": "9876543210",
                "buyer_address": "Singheshwar, Madhepura, Bihar 852128",
                "delivery_address": "Singheshwar, Madhepura, Bihar 852128",
                "payment_method": "COD",
            },
        )
        self.assertEqual(order_resp.status_code, 200)
        order_id = order_resp.json()["order"]["order_id"]

        wh = self.client.post(
            "/api/webhooks/logistics",
            json={
                "order_id": order_id,
                "shipment_id": "998877",
                "awb": "SR-AWB-123456",
                "current_status": "OUT FOR DELIVERY",
                "courier_name": "Porter 2-Wheeler",
                "rider_name": "Suresh Kumar",
                "rider_phone": "9123456789",
            },
        )
        self.assertEqual(wh.status_code, 200)
        self.assertTrue(wh.json()["matched"])
        self.assertEqual(wh.json()["tracking_stage"], "out_for_delivery")

        my_orders = self.client.get("/api/orders?email=logbuyer@example.com", headers={"Authorization": f"Bearer {token}"}).json()["orders"]
        matched = next(o for o in my_orders if o["order_id"] == order_id)
        self.assertEqual(matched["tracking_id"], "SR-AWB-123456")
        self.assertEqual(matched["logistics_partner"], "Porter 2-Wheeler")
        self.assertEqual(matched["driver_name"], "Suresh Kumar")
        self.assertEqual(matched["tracking_url"], "https://shiprocket.co/tracking/SR-AWB-123456")

    def test_delivery_50km_radius_lock(self):
        reg = self.client.post(
            "/api/register",
            json={"name": "Radius Buyer", "email": "radiusbuyer@example.com", "password": "secret123", "role": "customer"},
        )
        token = reg.json()["token"]
        listings = self.client.get("/api/listings").json()["listings"]
        # Pick a Bihar listing and try delivering to West Bengal (721657)
        bihar_item = next(l for l in listings if "bihar" in l["location"].lower() or "madhepura" in l["location"].lower())
        blocked = self.client.post(
            "/api/orders",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "listing_id": bihar_item["id"],
                "quantity_kg": 2,
                "delivery_mode": "delivery",
                "buyer_name": "Radius Buyer",
                "buyer_email": "radiusbuyer@example.com",
                "buyer_phone": "9876543210",
                "buyer_address": "Haldia, West Bengal 721657",
                "delivery_address": "Haldia, West Bengal 721657",
                "payment_method": "COD",
            },
        )
        self.assertEqual(blocked.status_code, 400)
        self.assertIn("50 km", blocked.json()["detail"])

        # Self-pickup is still allowed regardless of buyer's home city
        pickup_ok = self.client.post(
            "/api/orders",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "listing_id": bihar_item["id"],
                "quantity_kg": 1,
                "delivery_mode": "pickup",
                "buyer_name": "Radius Buyer",
                "buyer_email": "radiusbuyer@example.com",
                "buyer_phone": "9876543210",
                "buyer_address": "Haldia, West Bengal 721657",
                "delivery_address": "",
                "payment_method": "COD",
            },
        )
        self.assertEqual(pickup_ok.status_code, 200)

    def test_production_infra_argon2_cookies_pagination_idempotency_metrics(self):
        # 1. Argon2id hashing + HttpOnly session cookie
        reg = self.client.post(
            "/api/register",
            json={"name": "Infra User", "email": "infrauser@example.com", "password": "strongpass99", "role": "customer"},
        )
        self.assertEqual(reg.status_code, 200)
        self.assertIn("ks_session", reg.cookies)
        row = main.db._get_conn().execute("SELECT password_hash FROM users WHERE email = ?", ("infrauser@example.com",)).fetchone()
        self.assertTrue(row["password_hash"].startswith("$argon2"))

        # Cookie-based auth works even without Authorization header
        orders_via_cookie = self.client.get("/api/orders", cookies={"ks_session": reg.json()["token"]})
        self.assertEqual(orders_via_cookie.status_code, 200)
        out = self.client.post("/api/logout")
        self.assertEqual(out.status_code, 200)

        # 2. Paginated /api/listings with search
        pg = self.client.get("/api/listings?page=2&limit=5&search=patna")
        self.assertEqual(pg.status_code, 200)
        pg_body = pg.json()
        self.assertEqual(pg_body["page"], 2)
        self.assertEqual(pg_body["limit"], 5)
        self.assertLessEqual(len(pg_body["listings"]), 5)
        self.assertGreater(pg_body["total"], 5)

        # 3. Idempotency-Key prevents duplicate orders
        listings = self.client.get("/api/listings?limit=3").json()["listings"]
        target = listings[0]
        idemp_hdrs = {
            "Authorization": f"Bearer {reg.json()['token']}",
            "Idempotency-Key": "test-idemp-key-001",
        }
        ord_payload = {
            "listing_id": target["id"],
            "quantity_kg": 1,
            "delivery_mode": "pickup",
            "buyer_name": "Infra User",
            "buyer_email": "infrauser@example.com",
            "buyer_phone": "9876543210",
            "buyer_address": "Patna",
            "delivery_address": "",
            "payment_method": "COD",
        }
        r1 = self.client.post("/api/orders", headers=idemp_hdrs, json=ord_payload)
        r2 = self.client.post("/api/orders", headers=idemp_hdrs, json=ord_payload)
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r1.json()["order"]["order_id"], r2.json()["order"]["order_id"])

        # 4. Health & p95 Metrics endpoints
        h = self.client.get("/api/health")
        self.assertEqual(h.status_code, 200)
        self.assertEqual(h.json()["status"], "healthy")
        m = self.client.get("/api/metrics")
        self.assertEqual(m.status_code, 200)
        m_body = m.json()
        self.assertIn("p95_ms", m_body)
        self.assertIn("circuits", m_body)


if __name__ == "__main__":
    unittest.main()
