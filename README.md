# Krishi-Sarthi V4.0 — Direct Farm-to-Home Commerce & Farmer AI Engine

A full-stack Agritech & zero-middleman direct commerce platform connecting verified Indian village farmers directly with urban & local families, powered by multi-agent AI across **14 Indian languages**.

## Core Modules
- **Siddha-Vyapar Marketplace:** 96+ farm-gate listings, 65 km GPS/hub deliverability ring, **Interactive Leaflet Farm Map**, dawn-harvest perishable flash deals, persistent **Farm Basket (Cart)**, Wishlist, and Weekly Organic Box Subscriptions.
- **Escrow Checkout, Invoices & Provenance:** Single & multi-item bundle checkout, Dawn/Evening delivery slots, Harit Credits crate-return rewards, UPI QR / Card / NetBanking / COD + Razorpay-compatible order/verify flow, printable Tax Invoice PDF + email dispatch, 5-stage live tracking, atomic stock-restore cancellation, and public `#trace/{order_id}` QR origin provenance pages.
- **Farmer Studio OS:** Incoming order fulfillment + 4-digit buyer delivery OTP escrow settlement, inventory pricing/pause/stock management, AI fair-price recommendation, **Recharts Khata Earnings Ledger** & KCC Loan-Proof Income PDF, shared village tempo vehicle pooling, B2B bulk RFQs, and Kisan Gear rental booking.
- **Agritech AI & Precision Field Tools:**
  - **Vani-Mandi:** Multi-turn SSE streaming advisor across 14 Indian languages, cross-browser Groq Whisper voice input (`/api/voice-transcribe`), MP3 TTS playback (`/api/tts`), and Voice-Guided Auto-Read mode.
  - **Krishi-Vigyan:** Groq Vision (`meta-llama/llama-4-scout-17b-16e-instruct`) **Leaf Disease Scanner** & **Soil Health Card OCR**, live 7-day **Open-Meteo** village weather & spray advisories, IoT drip/moisture telemetry preview, and seasonal crop planning.
  - **Mandi-Sarathi:** 14-day APMC vs Siddha-Vyapar vs MSP trend charts + net profit calculator.
  - **Yojna-Mitra & Patra-Lekhak:** Eligibility audit, scheme deadline calendar, KVK/CSC desk directory, PMFBY 72-hour crop-loss claim preset, and Unicode printable PDF applications.
  - **Voice Chaupal & Admin Console:** Cross-language voice/text community forum and admin KYC / support ticket governance desk.

## Tech Stack
- **Frontend:** React 18, Vite 6, Tailwind CSS, Recharts, Leaflet, `qrcode.react`, Lucide Icons, Offline PWA (`manifest.json` + `sw.js`)
- **Backend:** FastAPI, SQLite (WAL), LangGraph + Groq (`gpt-oss-120b`, `llama-4-scout-17b`, `whisper-large-v3-turbo`), PyJWT, `fpdf2`, Gmail SMTP

## Quick Start (Local Development)
1. **Backend API (`:8000`):**
   ```bash
   cd backend
   ../venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000
   ```
2. **Frontend Dev Server (`:5173`):**
   ```bash
   cd frontend
   npm run dev
   ```
3. **Run Tests & Build:**
   ```bash
   ./venv/bin/python -m unittest discover -s backend/tests -v
   cd frontend && npm run build
   ```

## Docker Deployment
```bash
docker compose up --build
```
Set `GROQ_API_KEY`, `JWT_SECRET`, `SMTP_EMAIL`, `SMTP_APP_PASSWORD`, and optional `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` inside `backend/.env`.
