import html as _html
import re
import os
import random
import smtplib
import time
from datetime import datetime, timezone, timedelta
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.mime.application import MIMEApplication
from typing import Optional

import html as _html
import requests
from dotenv import load_dotenv
from fastapi import FastAPI, BackgroundTasks, Depends, Header, HTTPException, File, Form, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from brotli_asgi import BrotliMiddleware
from pydantic import BaseModel

import auth_deps
import db
import db_extras
from auth_deps import issue_token
from agents import krishi_graph, LANG_CODE_MAP, translate_texts_batch, transcribe_audio_bytes
from routers import admin, agritech, commerce, farmer, logistics
from services.infra import cache, get_tracer, idempotency_store, latency_monitor, logger as infra_logger, new_request_id
from tools import get_mandi_comparison, recommend_crop_plan, SCHEMES_DB
from vision_weather import fetch_village_weather
from seed_catalog_extra import build_extra_100_listings, build_extra_1000_listings, build_extra_2000_listings
from seed_catalog_india_10k import build_extra_10000_listings

load_dotenv()


def generate_invoice_pdf_bytes(order: dict) -> bytes:
    """Generate a clean Krishi-Sarthi Farm-to-Home PDF Tax Invoice in memory."""
    from fpdf import FPDF
    from fpdf.enums import XPos, YPos

    def clean(val):
        txt = str(val or "").replace("₹", "Rs. ")
        return txt.encode("latin-1", "replace").decode("latin-1")

    pdf = FPDF()
    pdf.add_page()
    pdf.set_auto_page_break(auto=True, margin=15)

    # Header Banner + Vector Leaf Logo
    pdf.set_fill_color(27, 107, 58)
    pdf.rect(10, 10, 190, 28, style="F")

    # White rounded logo badge with green leaf emblem
    pdf.set_fill_color(255, 255, 255)
    pdf.rect(15, 15, 16, 16, style="F")
    pdf.set_fill_color(27, 107, 58)
    pdf.polygon([(23, 17.5), (27.5, 21), (26.5, 26), (23, 28), (19.5, 26), (18.5, 21)], style="F")
    pdf.set_draw_color(255, 255, 255)
    pdf.set_line_width(0.6)
    pdf.line(23, 19, 23, 28.5)
    pdf.line(23, 23.5, 25.5, 21.5)
    pdf.line(23, 25.5, 20.5, 23.5)

    order_id = clean(order.get("order_id", "KS-ORD-000000"))
    tracking_id = clean(order.get("tracking_id", "KS-TRK-LIVE"))
    ordered_at = clean(order.get("ordered_at", ""))
    buyer_name = clean(order.get("buyer_name", "Customer"))
    buyer_phone = clean(order.get("buyer_phone", ""))
    delivery_addr = clean(order.get("delivery_address") or order.get("buyer_address") or "Farm-Gate Pickup")
    farmer_name = clean(order.get("farmer", "Verified Farmer"))
    farm_loc = clean(order.get("farm_location", "India"))
    pay_method = clean(order.get("payment_method", "UPI"))
    pay_status = clean(order.get("payment_status", "Paid"))
    badge_txt = "PAY ON DELIVERY" if "COD" in pay_method.upper() else "PAID - DIRECT TRADE"

    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 18)
    pdf.set_xy(35, 14)
    pdf.cell(101, 8, "Krishi-Sarthi Organic", new_x=XPos.RIGHT, new_y=YPos.TOP)
    pdf.set_font("Helvetica", "B", 10)
    pdf.cell(58, 8, badge_txt, align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "", 9)
    pdf.set_x(35)
    pdf.cell(159, 6, "Zero-Middleman Farm-to-Home Tax Invoice & Official Receipt", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "", 8)
    pdf.set_x(35)
    pdf.cell(159, 5, "Support: +91 6203295300  |  Email: krishisarthii@gmail.com", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_text_color(26, 31, 28)
    pdf.ln(8)

    pdf.set_font("Helvetica", "B", 10)
    pdf.cell(95, 6, f"Invoice / Order ID: {order_id}", new_x=XPos.RIGHT, new_y=YPos.TOP)
    pdf.cell(95, 6, f"Tracking ID: {tracking_id}", align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "", 9)
    pdf.cell(95, 6, f"Order Date: {ordered_at}", new_x=XPos.RIGHT, new_y=YPos.TOP)
    pdf.cell(95, 6, f"Payment: {pay_method} ({pay_status})", align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(4)

    # Dynamic Two-Column Customer & Traceability Box (never overflows or truncates mid-word)
    box_top = pdf.get_y()
    col_w = 86
    left_heading = "BILLED TO (CUSTOMER):"
    right_heading = "FARMER & ORIGIN TRACEABILITY:"
    left_body = f"{buyer_name}" + (f" ({buyer_phone})" if buyer_phone else "") + f"\nAddress: {delivery_addr}"
    right_body = f"Farmer: {farmer_name}\nOrigin: {farm_loc}"

    pdf.set_font("Helvetica", "", 8.5)
    left_lines = pdf.multi_cell(col_w, 4.5, left_body, dry_run=True, output="LINES")
    right_lines = pdf.multi_cell(col_w, 4.5, right_body, dry_run=True, output="LINES")
    max_lines = max(len(left_lines), len(right_lines), 2)
    box_h = 11 + max_lines * 4.5 + 3

    pdf.set_fill_color(250, 248, 245)
    pdf.set_draw_color(220, 215, 205)
    pdf.rect(10, box_top, 190, box_h, style="DF")

    pdf.set_xy(14, box_top + 3.5)
    pdf.set_font("Helvetica", "B", 8.5)
    pdf.cell(col_w, 5, left_heading, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_x(14)
    pdf.set_font("Helvetica", "", 8.5)
    pdf.multi_cell(col_w, 4.5, left_body)

    pdf.set_xy(106, box_top + 3.5)
    pdf.set_font("Helvetica", "B", 8.5)
    pdf.cell(col_w, 5, right_heading, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_x(106)
    pdf.set_font("Helvetica", "", 8.5)
    pdf.multi_cell(col_w, 4.5, right_body)

    pdf.set_y(box_top + box_h + 5)

    # Line Item Table Header
    pdf.set_fill_color(27, 107, 58)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 9)
    pdf.cell(92, 9, "  Organic Produce Item", fill=True)
    pdf.cell(24, 9, "Quantity", align="C", fill=True)
    pdf.cell(34, 9, "Farm-Gate Rate", align="R", fill=True)
    pdf.cell(40, 9, "Amount (INR)  ", align="R", fill=True, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    # Line Item Row(s)
    items_list = order.get("items") or [
        {
            "crop": order.get("crop", "Organic Produce"),
            "quantity_kg": order.get("quantity_kg", 1),
            "price_per_kg": order.get("price_per_kg", 0),
            "subtotal": order.get("crop_subtotal") or order.get("crop_total") or 0,
        }
    ]
    qty = float(order.get("quantity_kg", 1) or 1)
    subtotal = float(order.get("crop_subtotal") or order.get("crop_total") or (qty * float(order.get("price_per_kg", 0) or 0)))
    del_fee = float(order.get("delivery_fee", 0) or 0)
    credits_used = float(order.get("harit_credits_used", 0) or 0)
    grand_total = float(order.get("grand_total", max(0.0, subtotal + del_fee - credits_used)) or 0)

    for it in items_list:
        c_name = clean(it.get("crop", "Organic Produce"))
        i_qty = float(it.get("quantity_kg", 1) or 1)
        i_rate = float(it.get("price_per_kg", 0) or 0)
        i_sub = float(it.get("subtotal") or round(i_qty * i_rate, 2))

        pdf.set_font("Helvetica", "B", 8.5)
        name_lines = pdf.multi_cell(88, 4.5, c_name, dry_run=True, output="LINES")
        row_h = max(10.5, len(name_lines) * 4.5 + 5.5)

        if pdf.get_y() + row_h > 270:
            pdf.add_page()

        row_y = pdf.get_y()
        pdf.set_xy(12, row_y + 1.5)
        pdf.set_text_color(26, 31, 28)
        pdf.multi_cell(88, 4.5, c_name)
        pdf.set_xy(12, row_y + 1.5 + len(name_lines) * 4.5)
        pdf.set_font("Helvetica", "", 7.5)
        pdf.set_text_color(91, 100, 95)
        pdf.cell(88, 3.5, "100% Chemical-Free Direct Harvest")

        pdf.set_text_color(26, 31, 28)
        pdf.set_font("Helvetica", "", 9)
        pdf.set_xy(102, row_y)
        pdf.cell(24, row_h, f"{i_qty:g} kg", align="C")
        pdf.cell(34, row_h, f"Rs. {i_rate:.2f}/kg", align="R")
        pdf.cell(40, row_h, f"Rs. {i_sub:.2f}  ", align="R")

        pdf.set_draw_color(236, 231, 221)
        pdf.line(10, row_y + row_h, 200, row_y + row_h)
        pdf.set_y(row_y + row_h)

    pdf.ln(5)

    # Totals Block
    pdf.set_text_color(26, 31, 28)
    pdf.set_font("Helvetica", "", 9)
    pdf.set_x(115)
    pdf.cell(45, 6, "Produce Subtotal:", align="L")
    pdf.cell(40, 6, f"Rs. {subtotal:.2f}  ", align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_x(115)
    pdf.cell(45, 6, "Logistics / Delivery:", align="L")
    pdf.cell(40, 6, f"Rs. {del_fee:.2f}  ", align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    if credits_used > 0:
        pdf.set_x(115)
        pdf.set_text_color(27, 107, 58)
        pdf.cell(45, 6, "Krishi Cash Redeemed:", align="L")
        pdf.cell(40, 6, f"-Rs. {credits_used:.2f}  ", align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_text_color(26, 31, 28)
    pdf.set_x(115)
    pdf.cell(45, 6, "Middleman Commission:", align="L")
    pdf.cell(40, 6, "Rs. 0.00 (0%)  ", align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_x(115)
    pdf.set_font("Helvetica", "B", 11)
    pdf.set_text_color(27, 107, 58)
    pdf.set_draw_color(26, 31, 28)
    pdf.cell(45, 9, "Total Paid:", border="T", align="L")
    pdf.cell(40, 9, f"Rs. {grand_total:.2f}  ", border="T", align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.ln(8)
    pdf.set_text_color(100, 105, 102)
    pdf.set_font("Helvetica", "I", 8)
    pdf.cell(190, 5, "Computer-generated Tax Invoice by Krishi-Sarthi. 100% direct payout guaranteed to farmer.", align="C", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(27, 107, 58)
    pdf.cell(190, 5, "Krishi-Sarthi Support: +91 6203295300  |  krishisarthii@gmail.com", align="C", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    return bytes(pdf.output())


app = FastAPI(title="Krishi-Sarthi API", version="4.0.0")

app.add_middleware(BrotliMiddleware, minimum_size=1000)
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def observability_middleware(request: Request, call_next):
    req_id = request.headers.get("X-Request-ID") or new_request_id()
    tracer = get_tracer()
    start = time.perf_counter()
    with tracer.start_as_current_span(f"{request.method} {request.url.path}") as span:
        span.set_attribute("http.method", request.method)
        span.set_attribute("http.target", request.url.path)
        span.set_attribute("http.request_id", req_id)
        try:
            response = await call_next(request)
        except Exception as exc:
            dur_ms = (time.perf_counter() - start) * 1000.0
            latency_monitor.record(dur_ms, 500)
            infra_logger.error(
                "Unhandled request error",
                extra={"request_id": req_id, "method": request.method, "path": request.url.path, "status_code": 500, "duration_ms": round(dur_ms, 2)},
                exc_info=exc,
            )
            raise
        dur_ms = (time.perf_counter() - start) * 1000.0
        latency_monitor.record(dur_ms, response.status_code)
        span.set_attribute("http.status_code", response.status_code)
        response.headers["X-Request-ID"] = req_id
        response.headers["X-Response-Time-Ms"] = f"{dur_ms:.2f}"
        if not request.url.path.startswith("/api/health"):
            infra_logger.info(
                f"{request.method} {request.url.path} -> {response.status_code}",
                extra={"request_id": req_id, "method": request.method, "path": request.url.path, "status_code": response.status_code, "duration_ms": round(dur_ms, 2)},
            )
        return response
app.include_router(commerce.router)
app.include_router(farmer.router)
app.include_router(agritech.router)
app.include_router(admin.router)
app.include_router(logistics.router)

# ---------------------------------------------------------------------------
# 96 RURAL INDIAN VILLAGE LISTINGS (45 ORGANIC + 51 GENERAL)
# Includes shared crops across both Organic & General for direct price comparison
# ---------------------------------------------------------------------------
CROP_IMAGE_RULES = [
    ("makhana", "/crops/makhana.svg"),
    ("fox nut", "/crops/makhana.svg"),
    ("jaggery", "/crops/jaggery.svg"),
    ("honey", "/crops/honey.svg"),
    ("litchi", "/crops/litchi.svg"),
    ("ginger", "/crops/ginger.svg"),
    ("chickpea", "/crops/chana.svg"),
    ("chana", "/crops/chana.svg"),
    ("masoor", "/crops/masoor.svg"),
    ("soyabean", "/crops/soyabean.svg"),
    ("sattu", "/crops/sattu.svg"),
    ("toor dal", "/crops/toor_dal.svg"),
    ("moong", "/crops/moong_dal.svg"),
    ("dal", "/crops/toor_dal.svg"),
    ("black mustard", "/crops/black_mustard.svg"),
    ("mustard", "https://imgs.search.brave.com/uPxgNqm546VaghxwDtfrbo-iqhXZHDV_Kbmp73W-yVo/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9hbWJy/YW9yZ2FuaWNzLmNv/bS91cGxvYWRzL3By/b2R1Y3RpbWFnZS8x/Nzc2OTMwNzQ3Lmpw/Zw"),
    ("jute", "/crops/jute.svg"),
    ("millet", "/crops/millet.svg"),
    ("ragi", "/crops/millet.svg"),
    ("bajra", "/crops/millet.svg"),
    ("jowar", "/crops/millet.svg"),
    ("okra", "/crops/okra.svg"),
    ("gourd", "/crops/gourd.svg"),
    ("groundnut", "/crops/groundnut.svg"),
    ("sesame", "/crops/sesame.svg"),
    ("tomato", "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80"),
    ("potato", "https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80"),
    ("wheat", "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80"),
    ("rice", "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80"),
    ("paddy", "https://images.unsplash.com/photo-1536304993881-ff6e9eefa2a6?auto=format&fit=crop&w=800&q=80"),
    ("onion", "https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80"),
    ("turmeric", "https://imgs.search.brave.com/5K7v8KwaYD_BU4UcpF1VZcG2yULMXnHoelUO4tyemsQ/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly93d3cu/Z3JlZW5kbmEuaW4v/Y2RuL3Nob3AvcHJv/ZHVjdHMvdHVybWVy/aWMtMS0xMDMweDY4/N182MDB4LmpwZz92/PTE3NDg2MTg3Njg"),
    ("garlic", "https://images.unsplash.com/photo-1540148426945-6cf22a6b2383?auto=format&fit=crop&w=800&q=80"),
    ("cauliflower", "https://images.unsplash.com/photo-1568584711075-3d021a7c3ca3?auto=format&fit=crop&w=800&q=80"),
    ("spinach", "https://images.unsplash.com/photo-1576045057995-568f588f82fb?auto=format&fit=crop&w=800&q=80"),
    ("coriander", "https://images.unsplash.com/photo-1576045057995-568f588f82fb?auto=format&fit=crop&w=800&q=80"),
    ("carrot", "https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?auto=format&fit=crop&w=800&q=80"),
    ("mango", "https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=800&q=80"),
    ("banana", "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=800&q=80"),
    ("maize", "https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=800&q=80"),
    ("chilli", "https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=800&q=80"),
    ("peas", "https://images.pexels.com/photos/255469/pexels-photo-255469.jpeg?auto=compress&cs=tinysrgb&w=800"),
    ("cabbage", "https://images.pexels.com/photos/2518893/pexels-photo-2518893.jpeg?auto=compress&cs=tinysrgb&w=800"),
    ("brinjal", "https://images.pexels.com/photos/321551/pexels-photo-321551.jpeg?auto=compress&cs=tinysrgb&w=800"),
    ("default", "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80"),
]

EXACT_CROP_IMAGES = {
    "Organic Mithila Makhana": "https://imgs.search.brave.com/Ah2HmEp7TwpOhpGtpxV6QQtJkyr9NhcPVmiHivXuy2A/rs:fit:500:0:1:0/g:ce/aHR0cHM6Ly9pbmR5/Z29vZC5jb20vY2Ru/L3Nob3AvZmlsZXMv/Mjk1MDI1ODM4Mi5w/bmc_dj0xNzMyNDA1/NTA3JndpZHRoPTE0/NDU",
    "Organic Fox Nut (Makhana)": "https://imgs.search.brave.com/Ah2HmEp7TwpOhpGtpxV6QQtJkyr9NhcPVmiHivXuy2A/rs:fit:500:0:1:0/g:ce/aHR0cHM6Ly9pbmR5/Z29vZC5jb20vY2Ru/L3Nob3AvZmlsZXMv/Mjk1MDI1ODM4Mi5w/bmc_dj0xNzMyNDA1/NTA3JndpZHRoPTE0/NDU",
    "Commercial Makhana": "https://imgs.search.brave.com/Ah2HmEp7TwpOhpGtpxV6QQtJkyr9NhcPVmiHivXuy2A/rs:fit:500:0:1:0/g:ce/aHR0cHM6Ly9pbmR5/Z29vZC5jb20vY2Ru/L3Nob3AvZmlsZXMv/Mjk1MDI1ODM4Mi5w/bmc_dj0xNzMyNDA1/NTA3JndpZHRoPTE0/NDU",
    "Organic Kodo Millet": "https://imgs.search.brave.com/QEPsNECh8ha08Z3FREu8z1NRYys8JbK6MdwFwL-3iow/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly93d3cu/aGVhbHRoeW9yZ2Fu/aWMuaW4vY2RuL3No/b3AvcHJvZHVjdHMv/ZGVodXNrZWQta29k/by1taWxsZXQtNTAw/eDUwMC1yZW1vdmVi/Zy1wcmV2aWV3XzEw/MjR4MTAyNEAyeC5w/bmc_dj0xNTY5ODUw/MzQx",
    "Organic Finger Millet (Ragi)": "https://imgs.search.brave.com/-4CdomNvxSH-mxLN36l8lg-tDYFikJboQWhUiY_gQkk/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly93d3cu/aGVhbHRoeW9yZ2Fu/aWMuaW4vY2RuL3No/b3AvcHJvZHVjdHMv/SGVhbHRoeU9yZ2Fu/aWNfUmFnaV8xMDI0/eDEwMjRAMnguanBn/P3Y9MTYxMjUyNjYy/MA",
    "Organic Pearl Millet (Bajra)": "https://imgs.search.brave.com/7ucoej995T71AvhbZyVC9JRsyLLWnnO-qSWPyBb0iUA/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly90aHVt/YnMuZHJlYW1zdGlt/ZS5jb20vYi9vcmdh/bmljLXBlYXJsLW1p/bGxldC1iYWpyYS1w/ZW5uaXNldHVtLWds/YXVjdW0tYm93bC1p/c29sYXRlZC1icm93/bi13b29kZW4tYmFj/a2dyb3VuZC1zZWxl/Y3RpdmUtZm9jdXMt/Ymx1ci0zMzc2NDA5/MjcuanBn",
    "White Pearl Millet": "https://imgs.search.brave.com/LhwZi6i6i4Jh6xBPKhQ76qc6WYGWAPqbbEBkNT18SOY/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9pbWcu/bWFnbmlmaWMuY29t/L3ByZW1pdW0tcGhv/dG8vYmFqcmEtcGVh/cmwtbWlsbGV0LXNv/cmdodW0tZ3JhaW5z/LWJvd2wtc2VsZWN0/aXZlLWZvY3VzXzQ2/NjY4OS0zNDczNy5q/cGc_c2VtdD1haXNf/aHlicmlkJnc9NzQw/JnE9ODA",
    "Jowar Sorghum Grain": "https://imgs.search.brave.com/H4GwaEVK2jmCo21aDYMeDgnfMK2a0dpwcGXI9aq_nBY/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9zdGF0/aWMudmVjdGVlenku/Y29tL3N5c3RlbS9y/ZXNvdXJjZXMvdGh1/bWJuYWlscy8wMDgv/MTIwLzIyMy9zbWFs/bC9qb3dhci1vci1z/b3JnaHVtLWdyYWlu/cy1waG90by5qcGc",
    "Organic Arhar Toor Dal": "https://imgs.search.brave.com/44Q3UFNtsac2v4kCI7GQYTtHEOT07fkXE0oBTBuhfXY/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9ydWtt/aW5pbTIuZmxpeGNh/cnQuY29tL2ltYWdl/LzgwMC84MDAveGlm/MHEvcHVsc2VzL2Mv/ei9zLzUwMC1vcmdh/bmljLXRvb3ItZGFs/LXBpZ2Vvbi1wZWEt/MS1hcmhhci1kYWwt/b3JnYW5pa3JpdGkt/b3JpZ2luYWwtaW1h/Z3NzbTVhaGU2cmZ4/cS5qcGVnP3E9ODA",
    "Split Toor Dal": "https://imgs.search.brave.com/Ag-HnNQTkA1ZCOIXVAMBb7ANS5jJk2RHdu9bAOVifqM/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9lbHlz/aXVtYWdyaWNvLmNv/bS93cC1jb250ZW50/L3VwbG9hZHMvMjAy/Ni8xMC9zcGxpdC1w/aWdlb24tcGVhLXRv/b3ItZGFsLWNsb3Nl/dXAud2VicA",
    "Organic Moong Dal": "https://imgs.search.brave.com/LmPQ3P4GeXC1zfAIB8w239zLTo-XMDSrgdz6S1wYA2w/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly96YW1h/b3JnYW5pY3MuY29t/L2Nkbi9zaG9wL2Zp/bGVzL1VudGl0bGVk/ZGVzaWduXzc5X2Uz/ZTRhZGUxLWJiYmEt/NDQ4Ny1hMDQyLWU5/M2JhODFmMGE3NC5w/bmc_dj0xNzU2NDQ5/NTQ2JndpZHRoPTEw/ODA",
    "Whole Moong Grain": "https://imgs.search.brave.com/UC8Wlxb1xPNlNSSdZKHRbOPmLoZG0UHi8-3-8B6v_fs/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9tZWRp/YS5pc3RvY2twaG90/by5jb20vaWQvMTMw/NTQyNjIwMS9waG90/by9jbG9zZS11cC1v/Zi1vcmdhbmljLWdy/ZWVuLWdyYW0tb3It/d2hvbGUtZ3JlZW4t/bW9vbmctZGFsLW9u/LWEtY2VyYW1pYy13/aGl0ZS1ib3dsLmpw/Zz9zPTYxMng2MTIm/dz0wJms9MjAmYz1m/dXp0RGIySWItdlpW/NHJfbHhOMEliSktQ/blJ3Vk9SdThTd1BV/SjlocjY4PQ",
    "Organic Shahi Litchi": "https://imgs.search.brave.com/mBNPOfql2ICpsKoWCSTjC_ezQu-qpJ8gn-oQZ4eNsj4/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9tLm1l/ZGlhLWFtYXpvbi5j/b20vaW1hZ2VzL0kv/ODE3MGkwTnNzR0wu/anBn",
    "Organic Kolhapur Jaggery": "https://imgs.search.brave.com/e_KoSV-nkeH3uk6jZfyeifUuwdpQ9O1eIFDueB7amWk/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly81Lmlt/aW1nLmNvbS9kYXRh/NS9IUC9JSi9NWS01/MzcyNDUyMC9vcmdh/bmljLWphZ2dlcnkt/NTAweDUwMC5qcGc",
    "Organic Palm Jaggery (Gur)": "https://imgs.search.brave.com/adU9XWu5iMNDaaDnLlNL2bbacOnoQYIBb0PgEbuSyso/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9tLm1l/ZGlhLWFtYXpvbi5j/b20vaW1hZ2VzL0kv/NzFXdlNwWEg2SUwu/anBn",
    "Sugarcane Jaggery Block": "https://imgs.search.brave.com/QvdBHP3rNx-kgHW725ZBsvFKpRIwYeiDZLimQyclInw/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9kaGFh/bmlmb29kcy5jb20v/Y2RuL3Nob3AvZmls/ZXMvTmF0dXJhbF9K/YWdnZXJ5X0Jsb2Nr/LndlYnA_dj0xNzg4/OTU0MTc4JndpZHRo/PTM4NDA",
    "Jaggery Powder (Shakkar)": "https://imgs.search.brave.com/Q1U5sEES0Vw86EzAAVAnWWbplTkuvFOj-o-8n6yaQLw/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly90My5m/dGNkbi5uZXQvanBn/LzE1LzIzLzM3Lzcw/LzM2MF9GXzE1MjMz/NzcwMTJfd3lnSTQw/TUxBb2NPbllBMk9V/QU5yelBoeWIwUWhs/WEYuanBn",
    "Organic Wild Forest Honey": "https://imgs.search.brave.com/vUZsapW55MSNJIuvGBbfMC_hMK4N94m5VRG3GjFjhdg/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly93d3cu/Z3JlZW5kbmEuaW4v/Y2RuL3Nob3AvcHJv/ZHVjdHMvd2lsZEhv/bmV5XzYwMHguanBn/P3Y9MTYwNDEzNzEw/OA",
    "Organic Coorg Blossom Honey": "https://imgs.search.brave.com/BM-ANcPhNbuBVaOnO1_k81Mcgjfk3VbA9ZqDMCCoQQY/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly90aWlt/Zy50aXN0YXRpYy5j/b20vZnAvMS8wMDcv/MTMxL2Zvb2QtZ3Jh/ZGUtb3JnYW5pYy1o/b25leS0zNDAuanBn",
    "Multiflora Farm Honey": "https://imgs.search.brave.com/0JzQProfsBiNXALwcH36yEMGEIICzV3ys5J3xaHYyts/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9jcGlt/Zy50aXN0YXRpYy5j/b20vMTA0OTg2NDIv/Yi80L05hdHVyYWwt/UHVyZS1Ib25leS4u/anBn",
    "Sundarban Multiflora Honey": "https://imgs.search.brave.com/K36SKzDY1kj6ieToTfZLG45o7TaDYiv-2LuZDi8C1JU/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly93d3cu/c3VuZGFyYmFuc2hv/bmV5LmNvbS9hc3Nl/dHMvaW1hZ2VzL2hv/bmV5LWZlYXR1cmUt/aW1hZ2UtODQweDQ4/MC5qcGc",
    "Organic Pahadi Ginger": "https://imgs.search.brave.com/8kWdMgHI3EDEb8KwVI0T0sZqzNwkIQS_lyXN2JEut_U/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9jcGlt/Zy50aXN0YXRpYy5j/b20vMTIzNDM1NzUv/Yi80L0ZyZXNoLUth/cmJpLUFuZ2xvbmct/R2luZ2VyLi53ZWJw",
    "Organic Kandhamal Ginger": "https://imgs.search.brave.com/8kWdMgHI3EDEb8KwVI0T0sZqzNwkIQS_lyXN2JEut_U/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9jcGlt/Zy50aXN0YXRpYy5j/b20vMTIzNDM1NzUv/Yi80L0ZyZXNoLUth/cmJpLUFuZ2xvbmct/R2luZ2VyLi53ZWJw",
    "Fresh Farm Ginger": "https://imgs.search.brave.com/hBq5dxv_qyNvDNyuLpKgbFTOeOkWwwpTHIzYyvHLfyk/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9tZWRp/YS5pc3RvY2twaG90/by5jb20vaWQvNDcx/ODE5ODA5L3Bob3Rv/L2ZyZXNoLWdpbmdl/ci5qcGc_cz02MTJ4/NjEyJnc9MCZrPTIw/JmM9anJSWU5zMDQ2/ZUhsbVpmSmpkY3R4/Y2VVb3Vmd3RaMEZh/d0lnYTlad01zVT0",
    "Organic Black Chickpea (Chana)": "https://imgs.search.brave.com/SDyzdd5FcYItDaAgJQ9dGBj7pBbw4JZHzoJasXvDNAE/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9zYXRv/cHJhZGhhbi5jb20v/Y2RuL3Nob3AvZmls/ZXMvb3JnYW5pYy1i/bGFjay1jaGFuYS04/MDBnLWthbGEtY2hh/bmEtdW5wb2xpc2hl/ZC1kZXNpLWJsYWNr/LWNoaWNrcGVhcy1i/ZW5nYWwtZ3JhbS1o/aWdoLXByb3RlaW4t/YnJvd24tY2hpY2tw/ZWFzLTI5NzgxNjlf/MTUwMHgxNTAwLndl/YnA_dj0xNzg3Njgz/OTM2",
    "Desi Chana Dal": "https://imgs.search.brave.com/J0-tnowA02oMQeQj2sSNpYnjrnedrdJVf7cvbouFNe0/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly93d3cu/aW5kaWFuaGVhbHRo/eXJlY2lwZXMuY29t/L3dwLWNvbnRlbnQv/dXBsb2Fkcy8yMDIx/LzA4L2NoYW5hLWRh/bC0wMS5qcGc",
    "Organic Masoor Lentil Dal": "https://imgs.search.brave.com/qaaqDxFDKo-4W2K81GRMc0LbDNefLm-drFcrq9DH8E8/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly92aWxs/YWdlb3JnYW5pY2Eu/Y29tL2Nkbi9zaG9w/L2ZpbGVzL2NfbWFz/b29yXzQucG5nP3Y9/MTc3MjcwMjU1MSZ3/aWR0aD0xNDQ1",
    "Organic Soyabean Grain": "https://imgs.search.brave.com/-42IKrYBYcambQlKRW850aTIWwvEUDMx1tRu1iAjXcM/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9taXR0/YWxvcmdhbmljcy5j/b20vY2RuL3Nob3Av/ZmlsZXMvMzFfOGYw/MmQ0NmMtNjA5OC00/ZTVjLWFmNmUtMTVk/ZTNkMjMxNjAwLndl/YnA_dj0xNzA0Mzc0/NDE3JndpZHRoPTE0/NDU",
    "Organic Sattu Roasted Gram": "https://imgs.search.brave.com/ZjiFpCPBfYsIyD1bja2_7yJ90wHkFZdl4uK208QV-68/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly93d3cu/Z3JlZW5kbmEuaW4v/Y2RuL3Nob3AvcHJv/ZHVjdHMvc2F0dHUy/Ml82MDB4LmpwZz92/PTE2MzI0MTM1MzI",
    "Black Mustard Seeds": "https://imgs.search.brave.com/q1Le65Czl24HtzchjuWk253Npx-CsiqMVKY0N-KAJl8/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly90aWlt/Zy50aXN0YXRpYy5j/b20vZnAvMS8wMDkv/NTAzL2JsYWNrLW11/c3RhcmQtc2VlZHMt/ODIwLmpwZw",
    "Golden Raw Jute Fiber": "https://imgs.search.brave.com/lKS129jD8ypFmONCRPeb-a7KfEqF-x31VFDt63bIODY/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9pbWcu/bWFnbmlmaWMuY29t/L3ByZW1pdW0tcGhv/dG8vdGhpY2stZ29s/ZGVuLWJ1bmRsZS13/ZXQtcmF3LWp1dGUt/ZmliZXItdGV4dHVy/ZS1iYWNrZ3JvdW5k/XzY1NjUxOC00NTAu/anBn",
    "Tossa Jute Bundle": "https://imgs.search.brave.com/HjVSXzlChKrMGdEtfm9L-NznSMFK-ipQviTcvotYcr0/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9pLmV0/c3lzdGF0aWMuY29t/LzM2NDk3MzE0L3Iv/aWwvMTFjOTFjLzcw/MzQ5NTg1NDkvaWxf/MzQweDI3MC43MDM0/OTU4NTQ5XzQzZW0u/anBn",
    "Bottle Gourd (Lauki)": "https://imgs.search.brave.com/VqcQR-xbFFvXw_hiDAZOZ1OxyotLqysMwBbuxSmzJec/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly90NC5m/dGNkbi5uZXQvanBn/LzIxLzg1LzUzLzMz/LzM2MF9GXzIxODU1/MzMzNjJfVGtnYnpX/alRQWU9wOWdHeVVx/VDJucjdpcHVhYVZ6/TEsuanBn",
    "Okra (Bhindi)": "https://imgs.search.brave.com/951Zp0RbskHP4xHguBftioorb7rEKSLymYA-22NTAao/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9tZWRp/YS5pc3RvY2twaG90/by5jb20vaWQvMTg1/NzgxNTAwOS9waG90/by9jbG9zZS11cC1v/Zi1sYWR5ZmluZ2Vy/cy12ZWdldGFibGUt/b24taGFuZC1jbG9z/ZS11cC1vZi1va3Jh/LWxhZHktZmluZ2Vy/cy1sYWR5LWZpbmdl/cnMtb3Itb2tyYS5q/cGc_cz02MTJ4NjEy/Jnc9MCZrPTIwJmM9/aGN1Xy10MVQ5T3Y2/UFBBOEQ4VDZtTXBt/Vm5UUUtXS2NfY1Jq/VEl0Z3J4MD0",
    "Groundnut Pods": "https://imgs.search.brave.com/dcuuJs6wNFoa35SyNhmLuAKPXVbeNvihnWgoJYgDicE/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9tZWRp/YS5pc3RvY2twaG90/by5jb20vaWQvMTQ0/MTg1MjQ4Ni9waG90/by9jbG9zZXVwLXNo/b3Qtb2YtYS1mYXJt/ZXItaG9sZGluZy1n/cm91bmRudXRzLWlu/LWluZGlhLmpwZz9z/PTYxMng2MTImdz0w/Jms9MjAmYz1BNWVm/U19jcGJkMXIyeXMx/UTVaTjNhXzNQeVZM/U2I4bTl1c2x6bHk3/Ujk0PQ",
    "Sesame Seeds (Til)": "https://imgs.search.brave.com/qckAMwxLTIk6ky-jJB5o-rpzpmSzacBD2IzU_Ip_ohw/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9zdGF0/aWMudmVjdGVlenku/Y29tL3N5c3RlbS9y/ZXNvdXJjZXMvdGh1/bWJuYWlscy8wNzUv/NTI4LzYwOC9zbWFs/bC9oZWFwLW9mLWZy/ZXNoLXdoaXRlLXNl/c2FtZS1zZWVkcy1p/c29sYXRlZC1vbi13/aGl0ZS1iYWNrZ3Jv/dW5kLXBob3RvLmpw/Zw",
    "Organic Coriander & Fenugreek": "https://imgs.search.brave.com/5ICltyuaL_BoyGQftNrq-HblmzuNEdZv26T8TWI9qSE/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9tZWRp/YS5pc3RvY2twaG90/by5jb20vaWQvMjE4/NzMyMTUzNy9waG90/by9jb3JpYW5kZXIt/c2VlZHMtZHJ5Lmpw/Zz9zPTYxMng2MTIm/dz0wJms9MjAmYz1K/WVoyYXI2UzNsLXNo/SlduSGFoNWxfdy1i/TzhiQ0hDeHc3bHdD/dmhrM0lZPQ",
    "Organic Red Matta Rice": "https://imgs.search.brave.com/Ek5TTJIzTlYRghT8KBett3rQm9w8-K5EDpWks-RR3lU/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9tLm1l/ZGlhLWFtYXpvbi5j/b20vaW1hZ2VzL0kv/NjFtU3NGVFdxckwu/anBn",
    "Sona Masoori Rice": "https://imgs.search.brave.com/zJwrR_03TG40qY5UB0MfipL8bfLBIvpkrSIvn843VU8/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly81Lmlt/aW1nLmNvbS9kYXRh/NS9TRUxMRVIvRGVm/YXVsdC8yMDI1Lzgv/NTM0MDEwODE2L1Za/L1pWL0VCLzQ3MzI0/NDk5L3NvbmEtbWFz/b29yaS1yaWNlLTUw/MHg1MDAuanBn",
    "Erode Finger Turmeric": "https://imgs.search.brave.com/pREEZhb-KThVpCgUK4b3k9CRO8thomQSeK6aUnVCuxM/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly92YXJu/eWFleHBvcnRzLmNv/bS93cC1jb250ZW50/L3VwbG9hZHMvMjAy/NS8wOC9lcm9kZS10/dXJtZXJpYy5qcGVn",
    "Sangli Haldi Turmeric": "https://imgs.search.brave.com/NRSi8TXg4TfD9No9xEEWtAUI-doIZoeWm0BAx4cWRZU/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9yYXNh/dHZhLmNvbS93cC1j/b250ZW50L3VwbG9h/ZHMvMjAyNC8wMi9S/UzE1Mi1QUy5qcGc",
    "Organic Heirloom Tomato": "https://imgs.search.brave.com/P2a-hdTDasxgpu-f2YIGMh25I9XAGbuhAsJaydrF7co/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9tLm1l/ZGlhLWFtYXpvbi5j/b20vaW1hZ2VzL0kv/MzFJR2NDUzA2akwu/anBn",
    "Organic Deshi Tomato": "https://imgs.search.brave.com/_MQ5zqJ9sTU6dwmqyyuKOq9aG1iE63KH7WsBfq7tJe4/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9jZG4u/c2hvcGFjY2luby5j/b20vcm9vdHovcHJv/ZHVjdHMvZnJ1aXRz/LW4tdmVnLTIzLTY2/NTI5MTc2NzAzNzg5/X2wuanBnP3Y9Njg2/P3BhcmFtPTE",
    "Organic Hill Tomato": "https://imgs.search.brave.com/eVEYZRyQK4YHk73yONBqAeTta5rnvpP8zh4kFud7iTU/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9jZG40/LnZvbHVzaW9uLnN0/b3JlL3BoOXh6LW85/ZWNzL3YvdnNwZmls/ZXMvcGhvdG9zL1RG/LTAyNDhNLTJULmpw/Zz92LWNhY2hlPTE3/MzEyNDk4MjI",
    "Organic Yellow Mustard": "https://imgs.search.brave.com/uPxgNqm546VaghxwDtfrbo-iqhXZHDV_Kbmp73W-yVo/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9hbWJy/YW9yZ2FuaWNzLmNv/bS91cGxvYWRzL3By/b2R1Y3RpbWFnZS8x/Nzc2OTMwNzQ3Lmpw/Zw",
    "Organic Desert Mustard": "https://imgs.search.brave.com/PdPd7alD38ziHrgCR3KCtwomwbaRtGCA68DBG21oZwM/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9jcGlt/Zy50aXN0YXRpYy5j/b20vMDY1MTcwMDQv/Yi80L09yZ2FuaWMt/TXVzdGFyZC1TZWVk/cy5qcGc",
    "Organic Lakadong Turmeric": "https://imgs.search.brave.com/5K7v8KwaYD_BU4UcpF1VZcG2yULMXnHoelUO4tyemsQ/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly93d3cu/Z3JlZW5kbmEuaW4v/Y2RuL3Nob3AvcHJv/ZHVjdHMvdHVybWVy/aWMtMS0xMDMweDY4/N182MDB4LmpwZz92/PTE3NDg2MTg3Njg",
    "Organic Nizamabad Turmeric": "https://imgs.search.brave.com/XGEQoaVk0diobP11KDKK9oNiYeGEjDMWPaq8axm0w-4/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly81Lmlt/aW1nLmNvbS9kYXRh/NS9TRUxMRVIvRGVm/YXVsdC8yMDIwLzgv/TU0vWFQvT0UvNjIz/NzU2NC9uaXphbWFi/YWQtdHVybWVyaWMt/ZmluZ2VyLWZyb20t/YW5kaHJhLXByYWRl/c2gtNTAweDUwMC5w/bmc",
    "Organic Gir Kesar Mango": "https://imgs.search.brave.com/961eAo2I2M2X2njBJ4RFeRCeB8zYMid8jJu8q5cp-0w/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9uYXR1/cmF6YW9yZ2FuaWMu/Y29tL3dwLWNvbnRl/bnQvdXBsb2Fkcy8y/MDIxLzAzLzEucG5n",
    "Organic Ratnagiri Alphonso Mango": "https://imgs.search.brave.com/HT87D7sebN6jOsSsJVCMuzEZl0LD2l-XWhvfsgImPIg/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9rb3Bh/Z2Fmb29kcy5jb20v/d3AtY29udGVudC91/cGxvYWRzLzIwMjUv/MDMvRFNDMDM2NDgt/MTQwMHgxNDAwLndl/YnA",
    "Hybrid Farm Tomato": "https://imgs.search.brave.com/K8ScMgxU_8lV0gNlz7XNTb0EM6YPMbx7ni4ilZXrNT8/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly90My5m/dGNkbi5uZXQvanBn/LzA0Lzc5LzEwLzUy/LzM2MF9GXzQ3OTEw/NTI3Ml9YVGdIaHhI/RDQybmE5WDl2aGRI/bFBacWU0RUNNa0ZP/bC5qcGc",
    "Desi Red Tomato": "https://imgs.search.brave.com/Gz-QKyigXplp1jGV5nwGDZiz1V4zTYKKG-PqC5C3YN8/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly93d3cu/ZWFydGh5dGFsZXMu/aW4vdXBsb2Fkcy9w/cm9kdWN0cy8zeC90/b21hdG8tZGVzaV8o/MykuanBnP3Y9Mjkw/NjIwMjYx",
    "Mandi Grade Tomato": "https://imgs.search.brave.com/3vjCBSBKSneeXwJmFB85sPlmWCdSmVdCDXmg7Tuad4Q/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly81Lmlt/aW1nLmNvbS9kYXRh/NS9BTkRST0lEL0Rl/ZmF1bHQvMjAyNi80/LzU5ODg3MzQ0OC9T/Wi9XRS9XVi8yNjcz/NzUzMjkvcHJvZHVj/dC1qcGVnLTUwMHg1/MDAuanBn",
    "Pusa Bold Mustard": "https://imgs.search.brave.com/uPxgNqm546VaghxwDtfrbo-iqhXZHDV_Kbmp73W-yVo/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9hbWJy/YW9yZ2FuaWNzLmNv/bS91cGxvYWRzL3By/b2R1Y3RpbWFnZS8x/Nzc2OTMwNzQ3Lmpw/Zw",
    "Robusta Green Banana": "https://imgs.search.brave.com/egfpC-Nq1UNpvg5WZxMG1pLNVVGPVEqTgxroum9z1s8/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly90aHVt/YnMuZHJlYW1zdGlt/ZS5jb20vYi9mcmVz/aC1ncmVlbi1yb2J1/c3RhLWJhbmFuYS1j/bG9zZS11cC12aWV3/LTI0ODY2MTM0MS5q/cGc",
    "Chiniya Banana Bunch": "https://imgs.search.brave.com/jwfelaMlseYWWnucVl_FZtKVU_A4WLc8tp5YiV9oBr4/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9zdGF0/aWMudmVjdGVlenku/Y29tL3N5c3RlbS9y/ZXNvdXJjZXMvdGh1/bWJuYWlscy8wNjkv/ODU4LzM3MS9zbWFs/bC9hLXZpYnJhbnQt/YnVuY2gtb2Ytcmlw/ZS15ZWxsb3ctYmFu/YW5hcy13aXRoLWRp/c3RpbmN0LWJsYWNr/LXNwZWNrbGVzLWFu/ZC1zbW9vdGgtdGV4/dHVyZS1waG90by5q/cGc",
    "Langra Mango": "https://imgs.search.brave.com/7eXY7rZptQDSSvXHTKHdkIpo3_684UetUy0MoyONLXs/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9tLm1l/ZGlhLWFtYXpvbi5j/b20vaW1hZ2VzL0kv/ODFhcFlVREJ5MEwu/anBn",
    "Totapuri Mango": "https://imgs.search.brave.com/BAsjpdQ-ufY5U6qC_nLXaCggBvLF_qC7snbFey6WQQg/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9jcGlt/Zy50aXN0YXRpYy5j/b20vMDYwNTgxNzcv/Yi80L1RvdGFwdXJp/LU1hbmdvLmpwZw",
}

def _resolve_image(crop_name: str) -> str:
    if crop_name in EXACT_CROP_IMAGES:
        return EXACT_CROP_IMAGES[crop_name]
    c = crop_name.lower()
    for key, url in CROP_IMAGE_RULES:
        if key != "default" and key in c:
            return url
    return "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80"

def _build_initial_listings():
    # 45 Distinct Organic Village Sellers & Products (includes shared comparison crops: Tomato, Potato, Wheat, Mustard, Onion, Rice, Turmeric, Honey, Mango, Jaggery)
    organic_specs = [
        ("Sushanto Mondal", "Organic Heirloom Tomato", 28.0, 55, "Ranaghat Village, Nadia, WB", 9.0),
        ("Kavita Devi", "Organic Deshi Tomato", 31.0, 42, "Itahari Village, Madhepura, Bihar", 6.5),
        ("Rameshwar Prasad", "Organic Hill Tomato", 34.0, 60, "Ramgarh Village, Nainital, Uttarakhand", 18.0),
        ("Ananya Das", "Organic Jyoti Potato", 22.0, 120, "Singheshwar, Madhepura, Bihar", 5.0),
        ("Harpreet Singh Gill", "Organic Kufri Potato", 25.0, 150, "Nabha Village, Patiala, Punjab", 14.0),
        ("Parimal Chaudhry", "Organic Sharbati Wheat", 36.0, 90, "Ara Village, Bhojpur, Bihar", 12.0),
        ("Devendra Patidar", "Organic MP Sehore Wheat", 42.0, 110, "Ichhawar Village, Sehore, MP", 16.0),
        ("Priya Sharma", "Organic Yellow Mustard", 95.0, 35, "Memari Village, Burdwan, WB", 11.0),
        ("Bhanwar Lal Bishnoi", "Organic Desert Mustard", 98.0, 48, "Osian Village, Jodhpur, Rajasthan", 19.0),
        ("Tukaram Shinde", "Organic Nashik Red Onion", 32.0, 85, "Lasalgaon Village, Nashik, Maharashtra", 15.0),
        ("Savita Jadhav", "Organic Garwa Onion", 35.0, 70, "Niphad Village, Nashik, Maharashtra", 13.0),
        ("Narayan Murthy", "Organic Gobindobhog Rice", 68.0, 75, "Bolpur Village, Birbhum, WB", 10.0),
        ("Lakshmi Narayanan", "Organic Ponni Boiled Rice", 64.0, 95, "Kumbakonam Village, Thanjavur, TN", 17.0),
        ("Bikramjit Borah", "Organic Lakadong Turmeric", 145.0, 28, "Laskein Village, West Jaintia, Meghalaya", 21.0),
        ("Sudhakar Rao", "Organic Nizamabad Turmeric", 132.0, 40, "Armoor Village, Nizamabad, Telangana", 14.5),
        ("Phulwa Devi", "Organic Mithila Makhana", 540.0, 22, "Manigachhi Village, Darbhanga, Bihar", 8.0),
        ("Maheshwar Jha", "Organic Fox Nut (Makhana)", 565.0, 18, "Benipatti Village, Madhubani, Bihar", 9.5),
        ("Rukmini Bai", "Organic Kodo Millet", 58.0, 65, "Dindori Village, Mandla, MP", 16.5),
        ("Siddharth Gowda", "Organic Finger Millet (Ragi)", 48.0, 105, "Mandya Village, Mandya, Karnataka", 12.5),
        ("Chandan Mahato", "Organic Pearl Millet (Bajra)", 44.0, 88, "Barmer Village, Barmer, Rajasthan", 20.0),
        ("Gopal Krishna", "Organic Arhar Toor Dal", 128.0, 52, "Latur Village, Latur, Maharashtra", 15.0),
        ("Sunita Kumari", "Organic Moong Dal", 118.0, 46, "Khagaria Village, Khagaria, Bihar", 7.5),
        ("Dhananjay Patel", "Organic Gir Kesar Mango", 110.0, 60, "Talala Village, Gir Somnath, Gujarat", 18.5),
        ("Pramod Sawant", "Organic Ratnagiri Alphonso Mango", 140.0, 45, "Dapoli Village, Ratnagiri, Maharashtra", 17.0),
        ("Shanti Bhushan", "Organic Shahi Litchi", 92.0, 38, "Bochaha Village, Muzaffarpur, Bihar", 11.0),
        ("Jitendra Yadav", "Organic Kolhapur Jaggery", 62.0, 80, "Panhala Village, Kolhapur, Maharashtra", 14.0),
        ("Meena Devi", "Organic Palm Jaggery (Gur)", 78.0, 35, "Jaynagar Village, South 24 Parganas, WB", 13.0),
        ("Tenzing Lepcha", "Organic Wild Forest Honey", 340.0, 20, "Kalimpong Village, Kalimpong, WB", 19.5),
        ("Raghavendra Hegde", "Organic Coorg Blossom Honey", 320.0, 25, "Virajpet Village, Kodagu, Karnataka", 16.0),
        ("Nirmala Devi", "Organic Himalayan Garlic", 165.0, 30, "Kullu Village, Kullu, HP", 22.0),
        ("Subhash Negi", "Organic Pahadi Ginger", 96.0, 42, "Almora Village, Almora, Uttarakhand", 18.0),
        ("Anwarul Haque", "Organic Snowball Cauliflower", 38.0, 50, "Malda Village, Malda, WB", 10.5),
        ("Rekha Verma", "Organic Desi Spinach (Palak)", 26.0, 32, "Barabanki Village, Barabanki, UP", 8.5),
        ("Balwant Singh", "Organic Red Winter Carrot", 34.0, 64, "Hisar Village, Hisar, Haryana", 12.0),
        ("Kishore Naik", "Organic Nendran Banana", 54.0, 75, "Wayanad Village, Wayanad, Kerala", 17.5),
        ("Ranjit Baruah", "Organic Bhut Jolokia Chilli", 210.0, 15, "Tezpur Village, Sonitpur, Assam", 20.5),
        ("Satyendra Tiwari", "Organic Green Chilli", 52.0, 40, "Saran Village, Chhapra, Bihar", 9.0),
        ("Bhagirathi Sahu", "Organic Kandhamal Ginger", 88.0, 55, "Phulbani Village, Kandhamal, Odisha", 16.0),
        ("Manju Devi", "Organic Sweet Baby Maize", 30.0, 70, "Purnia Village, Purnia, Bihar", 7.0),
        ("Harishankar Joshi", "Organic Black Chickpea (Chana)", 84.0, 62, "Bundi Village, Bundi, Rajasthan", 15.5),
        ("Vimala Devi", "Organic Masoor Lentil Dal", 94.0, 58, "Katihar Village, Katihar, Bihar", 8.0),
        ("Prakash Deshmukh", "Organic Soyabean Grain", 66.0, 90, "Washim Village, Washim, Maharashtra", 14.0),
        ("Tapas Chakraborty", "Organic Red Matta Rice", 72.0, 68, "Bankura Village, Bankura, WB", 12.0),
        ("Indira Devi", "Organic Coriander & Fenugreek", 48.0, 28, "Kota Village, Kota, Rajasthan", 13.5),
        ("Sanjay Kumar Singh", "Organic Sattu Roasted Gram", 105.0, 40, "Nalanda Village, Nalanda, Bihar", 10.0),
    ]

    # 51 Distinct Non-Organic / General Village Sellers & Products (includes shared comparison crops at conventional mandi prices)
    general_specs = [
        ("Bhola Nath Mahto", "Hybrid Farm Tomato", 21.0, 110, "Hajipur Village, Vaishali, Bihar", 8.5),
        ("Subrata Das", "Desi Red Tomato", 23.0, 95, "Barasat Village, North 24 Parganas, WB", 11.0),
        ("Kailash Chand", "Mandi Grade Tomato", 20.0, 140, "Kolar Village, Kolar, Karnataka", 15.0),
        ("Rishav Kumar", "Lokwan Farm Wheat", 28.0, 180, "Singheshwar, Madhepura, Bihar", 5.5),
        ("Gurpreet Singh", "Punjab HD-2967 Wheat", 27.0, 250, "Moga Village, Moga, Punjab", 14.0),
        ("Ramakant Dubey", "UP Malviya Wheat", 29.0, 200, "Basti Village, Basti, UP", 12.5),
        ("Dinesh Mandal", "Jyoti Table Potato", 17.0, 220, "Arambagh Village, Hooghly, WB", 10.0),
        ("Suresh Yadav", "Agra Cold-Store Potato", 16.0, 300, "Fatehabad Village, Agra, UP", 13.0),
        ("Pankaj Kumar", "Pusa Bold Mustard", 74.0, 90, "Alwar Village, Alwar, Rajasthan", 16.0),
        ("Nirmal Sarkar", "Black Mustard Seeds", 78.0, 75, "Krishnanagar Village, Nadia, WB", 9.5),
        ("Ganesh Pawar", "Nashik Pol Onion", 24.0, 190, "Pimpalgaon Village, Nashik, Maharashtra", 14.5),
        ("Ashok Solanki", "Mahuva White Onion", 26.0, 160, "Mahuva Village, Bhavnagar, Gujarat", 17.0),
        ("Manoj Ghosh", "Golden Raw Jute Fiber", 68.0, 200, "Tarakeswar Village, Hooghly, WB", 18.0),
        ("Abdul Karim", "Tossa Jute Bundle", 65.0, 175, "Murshidabad Village, Murshidabad, WB", 13.5),
        ("Pradip Roy", "Swarna Parboiled Rice", 38.0, 240, "Bardhaman Village, Purba Bardhaman, WB", 11.5),
        ("Venkatesh Naidu", "Sona Masoori Rice", 46.0, 210, "Nellore Village, Nellore, AP", 16.5),
        ("Harendra Singh", "Katarni Paddy Grain", 32.0, 165, "Banka Village, Banka, Bihar", 9.0),
        ("Murlidhar Sharma", "Erode Finger Turmeric", 98.0, 80, "Gobichettipalayam, Erode, TN", 18.0),
        ("Rajeshwar Rao", "Sangli Haldi Turmeric", 104.0, 70, "Miraj Village, Sangli, Maharashtra", 15.5),
        ("Vijayalakshmi", "Robusta Green Banana", 32.0, 130, "Theni Village, Theni, TN", 14.0),
        ("Shambhu Nath", "Chiniya Banana Bunch", 35.0, 95, "Naugachia Village, Bhagalpur, Bihar", 8.0),
        ("Dilip Chauhan", "Totapuri Mango", 65.0, 120, "Chittoor Village, Chittoor, AP", 17.5),
        ("Farooq Ahmed", "Langra Mango", 78.0, 85, "Malihabad Village, Lucknow, UP", 12.0),
        ("Ratan Lal", "Sugarcane Jaggery Block", 44.0, 150, "Muzaffarnagar Village, UP", 11.0),
        ("Babasaheb Patil", "Jaggery Powder (Shakkar)", 48.0, 110, "Satara Village, Satara, Maharashtra", 14.0),
        ("Santosh Kumar", "Multiflora Farm Honey", 210.0, 45, "Saharanpur Village, UP", 13.0),
        ("Pranab Dutta", "Sundarban Multiflora Honey", 225.0, 38, "Gosaba Village, South 24 Parganas, WB", 19.0),
        ("Naresh Kumawat", "Rajasthani Garlic Bulb", 115.0, 75, "Baran Village, Baran, Rajasthan", 16.0),
        ("Deepak Thakur", "Fresh Farm Ginger", 68.0, 88, "Aurangabad Village, Bihar", 10.5),
        ("Kiran Mondal", "Winter Cauliflower", 24.0, 115, "Habra Village, North 24 Parganas, WB", 9.0),
        ("Umesh Prasad", "Green Spinach Bundle", 18.0, 60, "Samastipur Village, Samastipur, Bihar", 7.5),
        ("Jagdish Jat", "Desi Orange Carrot", 22.0, 125, "Sikar Village, Sikar, Rajasthan", 15.0),
        ("Mukesh Patel", "Hybrid Yellow Maize", 24.0, 230, "Dahod Village, Dahod, Gujarat", 14.5),
        ("Arvind Paswan", "Rabi Maize Grain", 23.0, 195, "Begusarai Village, Begusarai, Bihar", 8.5),
        ("Narayan Sahu", "Split Toor Dal", 96.0, 100, "Bargarh Village, Bargarh, Odisha", 16.0),
        ("Hemant Verma", "Desi Chana Dal", 76.0, 115, "Vidisha Village, Vidisha, MP", 13.5),
        ("Rambabu Yadav", "Whole Moong Grain", 88.0, 90, "Gaya Village, Gaya, Bihar", 10.0),
        ("Keshav Reddy", "Guntur Red Chilli", 142.0, 65, "Tenali Village, Guntur, AP", 18.5),
        ("Shankar Lal", "Mathania Red Chilli", 155.0, 55, "Mathania Village, Jodhpur, Rajasthan", 19.0),
        ("Birendra Jha", "Commercial Makhana", 420.0, 40, "Supaul Village, Supaul, Bihar", 7.0),
        ("Subhashis Sen", "Miniket White Rice", 44.0, 200, "Bishnupur Village, Bankura, WB", 12.0),
        ("Dharmendra Singh", "Basmati 1121 Paddy", 56.0, 175, "Karnal Village, Karnal, Haryana", 13.0),
        ("Govindaraj", "White Pearl Millet", 32.0, 140, "Villupuram Village, TN", 16.5),
        ("Laxman Rathod", "Jowar Sorghum Grain", 36.0, 130, "Solapur Village, Solapur, Maharashtra", 15.0),
        ("Suman Devi", "Green Peas (Matar)", 38.0, 75, "Jabalpur Village, Jabalpur, MP", 12.5),
        ("Tapan Barman", "Bottle Gourd (Lauki)", 19.0, 95, "Cooch Behar Village, WB", 11.0),
        ("Omprakash Saini", "Cabbage Head", 16.0, 150, "Panipat Village, Panipat, Haryana", 12.0),
        ("Anil Kumbhar", "Brinjal (Baingan)", 24.0, 85, "Belgaum Village, Belagavi, Karnataka", 14.0),
        ("Raju Mistri", "Okra (Bhindi)", 32.0, 70, "Dhanbad Village, Jharkhand", 10.5),
        ("Praveen Nayak", "Groundnut Pods", 68.0, 120, "Junagadh Village, Junagadh, Gujarat", 17.5),
        ("Satish Chandra", "Sesame Seeds (Til)", 118.0, 65, "Jhansi Village, Jhansi, UP", 15.0),
    ]

    listings = []
    idx = 1
    for farmer, crop, price, qty, loc, dist in organic_specs:
        listings.append({
            "id": idx,
            "farmer": farmer,
            "crop": crop,
            "price_per_kg": price,
            "quantity_kg": float(qty),
            "location": loc,
            "distance_km": dist,
            "organic": True,
            "image_url": _resolve_image(crop),
        })
        idx += 1

    for farmer, crop, price, qty, loc, dist in general_specs:
        listings.append({
            "id": idx,
            "farmer": farmer,
            "crop": crop,
            "price_per_kg": price,
            "quantity_kg": float(qty),
            "location": loc,
            "distance_km": dist,
            "organic": False,
            "image_url": _resolve_image(crop),
        })
        idx += 1

    listings.extend(build_extra_100_listings(start_id=idx))
    idx += 100
    listings.extend(build_extra_1000_listings(start_id=idx))
    idx += 1000
    listings.extend(build_extra_2000_listings(start_id=idx))
    idx += 2000
    listings.extend(build_extra_10000_listings(start_id=idx))
    return listings

OTP_STORE = {}
db.init_db(_build_initial_listings())
db_extras.ensure_seed_community_data()

# ---------------------------------------------------------------------------
# PYDANTIC SCHEMAS
# ---------------------------------------------------------------------------
class ListingCreate(BaseModel):
    farmer: str
    crop: str
    price_per_kg: float
    quantity_kg: float
    location: str
    organic: bool = True
    image_url: Optional[str] = ""
    bio_inputs: str = "Vermicompost + Jeevamrit + Neem Cake"


class OrderCreate(BaseModel):
    listing_id: int
    buyer_name: str
    buyer_email: str = ""
    buyer_phone: str
    buyer_address: str = ""
    delivery_address: str = ""
    quantity_kg: float
    delivery_mode: str = "delivery"
    delivery_slot: str = "Dawn Harvest (6 AM - 9 AM)"
    payment_method: str = "UPI"
    payment_detail: str = ""
    use_harit_credits: bool = False
    crate_return: bool = True
    razorpay_order_id: str = ""
    razorpay_payment_id: str = ""

class SendOtpRequest(BaseModel):
    identifier: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    name: Optional[str] = None
    role: Optional[str] = 'customer'


class VerifyOtpRequest(BaseModel):
    identifier: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    otp: str
    name: Optional[str] = None
    role: Optional[str] = None
    referral_code: Optional[str] = ""


class DealAlertRequest(BaseModel):
    email: str = "krishisarthii@gmail.com"
    name: str = "Customer"

class VaniRequest(BaseModel):
    query: str
    language: str = "en"
    agent: str = "auto"
    context_data: str = ""


class CropPlanRequest(BaseModel):
    soil_type: str = ""
    land_acres: float = 0.0
    water_access: str = ""
    climate: str = "December Rabi"
    location: str = ""
    language: str = "en"


class SupportTicketRequest(BaseModel):
    name: str
    phone_or_email: str
    category: str = "General Help & Guidance"
    subject: str = ""
    description: str


class TranslateRequest(BaseModel):
    language: str = "en"
    texts: list[str]


class TTSRequest(BaseModel):
    language: str = "en"
    text: str

# ---------------------------------------------------------------------------
# EMAIL HELPERS (Brevo HTTPS API on Render Free Tier + Gmail SMTP Fallback)
# ---------------------------------------------------------------------------
def is_email_configured() -> bool:
    brevo_key = os.getenv("BREVO_API_KEY", "").strip()
    smtp_user = os.getenv("SMTP_EMAIL", "").strip()
    smtp_pass = os.getenv("SMTP_APP_PASSWORD", "").strip()
    return bool(brevo_key or (smtp_user and smtp_pass))


def _send_html_email(
    recipient: str,
    subject: str,
    plain_text: str,
    html_body: str,
    order: Optional[dict] = None,
) -> bool:
    recipient_clean = (recipient or "").strip().lower()
    if not recipient_clean or "@" not in recipient_clean:
        return False

    brevo_key = os.getenv("BREVO_API_KEY", "").strip()
    smtp_user = os.getenv("SMTP_EMAIL", "").strip()
    smtp_pass = os.getenv("SMTP_APP_PASSWORD", "").strip().replace(" ", "")
    sender_email = (os.getenv("BREVO_SENDER_EMAIL", "").strip() or smtp_user or get_admin_email()).lower()

    pdf_bytes = None
    pdf_filename = ""
    if order is not None:
        pdf_bytes = generate_invoice_pdf_bytes(order)
        pdf_filename = f"Krishi-Sarthi_Invoice_{order.get('order_id', 'ORDER')}.pdf"

    if brevo_key and sender_email:
        try:
            import base64 as _b64

            payload = {
                "sender": {"name": "Krishi-Sarthi", "email": sender_email},
                "to": [{"email": recipient_clean}],
                "subject": subject,
                "textContent": plain_text,
                "htmlContent": html_body,
            }
            if pdf_bytes is not None:
                payload["attachment"] = [
                    {"content": _b64.b64encode(pdf_bytes).decode("ascii"), "name": pdf_filename}
                ]
            resp = requests.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "api-key": brevo_key,
                    "Content-Type": "application/json",
                    "accept": "application/json",
                },
                json=payload,
                timeout=12,
            )
            if 200 <= resp.status_code < 300:
                return True
            print(f"[Brevo Email Error] HTTP {resp.status_code}: {resp.text[:250]}")
        except Exception as e:
            print(f"[Brevo Dispatch Error] {e}")

    if not smtp_user or not smtp_pass:
        return False

    try:
        msg = MIMEMultipart("mixed")
        msg["Subject"] = subject
        msg["From"] = f"Krishi-Sarthi <{smtp_user}>"
        msg["To"] = recipient_clean
        msg.attach(MIMEText(plain_text, "plain"))
        msg.attach(MIMEText(html_body, "html"))

        if pdf_bytes is not None:
            _pdf_part = MIMEApplication(pdf_bytes, _subtype="pdf")
            _pdf_part.add_header("Content-Disposition", "attachment", filename=pdf_filename)
            msg.attach(_pdf_part)

        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=12) as server:
            server.login(smtp_user, smtp_pass)
            server.sendmail(smtp_user, [recipient_clean], msg.as_string())
        return True
    except Exception as e:
        print(f"[Email Dispatch Error] {e}")
        return False


def get_admin_email() -> str:
    return os.getenv("SUPPORT_EMAIL", "krishisarthii@gmail.com").strip().lower() or "krishisarthii@gmail.com"


def _resolve_farmer_email(conn, listing_id: Optional[int], farmer_name: str = "") -> str:
    row = None
    if listing_id is not None:
        row = conn.execute("SELECT owner_email, farmer FROM listings WHERE id = ?", (listing_id,)).fetchone()
    owner_email = (row["owner_email"] if row else "") or ""
    owner_email = owner_email.strip().lower()
    if "@" in owner_email and "." in owner_email.split("@")[-1]:
        return owner_email
    name_to_find = ((row["farmer"] if row else "") or farmer_name or "").strip().lower()
    if name_to_find:
        u_row = conn.execute(
            "SELECT email FROM users WHERE lower(name) = ? AND lower(role) IN ('farmer', 'admin') ORDER BY created_at DESC LIMIT 1",
            (name_to_find,),
        ).fetchone()
        if u_row:
            u_email = (u_row["email"] or "").strip().lower()
            if "@" in u_email and "." in u_email.split("@")[-1]:
                return u_email
    return ""


def notify_farmers_new_order(
    background_tasks: Optional[BackgroundTasks],
    order: dict,
    listing_id: Optional[int] = None,
) -> list[str]:
    """Email each farmer whose harvest was ordered (without revealing customer's delivery OTP)."""
    items = order.get("items") or [
        {
            "listing_id": listing_id or order.get("listing_id"),
            "crop": order.get("crop", "Organic Produce"),
            "farmer": order.get("farmer", "Farmer"),
            "farm_location": order.get("farm_location", ""),
            "quantity_kg": order.get("quantity_kg", 0),
            "price_per_kg": order.get("price_per_kg", 0),
            "subtotal": order.get("crop_total") or order.get("crop_subtotal") or 0,
        }
    ]
    grouped: dict[str, list[dict]] = {}
    with db._LOCK:
        conn = db._get_conn()
        for it in items:
            f_email = _resolve_farmer_email(conn, it.get("listing_id"), it.get("farmer", ""))
            if f_email:
                grouped.setdefault(f_email, []).append(it)

    notified: list[str] = []
    oid = order.get("order_id", "")
    buyer_name = order.get("buyer_name", "Customer")
    buyer_phone = order.get("buyer_phone", "")
    delivery_mode = order.get("delivery_mode", "delivery")
    delivery_slot = order.get("delivery_slot", "Dawn Harvest (6 AM - 9 AM)")
    delivery_addr = order.get("delivery_address", "")
    pay_status = order.get("payment_status", "PAID")

    for f_email, f_items in grouped.items():
        farmer_name = f_items[0].get("farmer") or "Kisan Partner"
        payout = round(sum(float(it.get("subtotal") or (float(it.get("quantity_kg", 0)) * float(it.get("price_per_kg", 0)))) for it in f_items), 2)
        item_lines_plain = "\n".join(
            f"- {it.get('crop')}: {it.get('quantity_kg')} kg @ Rs.{it.get('price_per_kg')}/kg = Rs.{float(it.get('subtotal') or 0):.2f}"
            for it in f_items
        )
        item_rows_html = "".join(
            f"<tr>"
            f"<td style='padding:8px 10px;color:#ffffff;font-size:13px;border-bottom:1px solid #2e2e33;'>{_html.escape(str(it.get('crop', '')))}</td>"
            f"<td style='padding:8px 10px;color:#d4d4d8;font-size:13px;border-bottom:1px solid #2e2e33;'>{it.get('quantity_kg', 0)} kg</td>"
            f"<td style='padding:8px 10px;color:#4ade80;font-size:13px;font-weight:700;border-bottom:1px solid #2e2e33;text-align:right;'>Rs.{float(it.get('subtotal') or 0):.2f}</td>"
            f"</tr>"
            for it in f_items
        )
        lead_crop = f_items[0].get("crop", "Harvest")
        subject = f"[New Order Received] {oid} - {lead_crop} (Rs.{payout:.2f} Direct Payout)"
        plain = (
            f"Namaste {farmer_name},\n\n"
            f"Good news! You have received a new direct order ({oid}) on Krishi-Sarthi:\n\n"
            f"{item_lines_plain}\n\n"
            f"Direct Farm Payout (0% Commission): Rs.{payout:.2f} ({pay_status})\n"
            f"Customer: {buyer_name} ({buyer_phone})\n"
            f"Fulfillment: {delivery_mode.upper()} | Slot: {delivery_slot}\n"
            f"Address: {delivery_addr}\n\n"
            f"Next Step: Open Farmer Studio to pack the harvest and verify the customer's 4-digit Delivery OTP at handover to release escrow."
        )
        html_body = (
            f'<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#18181b;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#f4f4f5;">'
            f'<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#202024;border-radius:12px;padding:28px;">'
            f'<tr><td style="font-size:14px;font-weight:800;color:#4ade80;padding-bottom:8px;">Krishi-Sarthi &bull; New Direct Order</td></tr>'
            f'<tr><td style="font-size:20px;font-weight:800;color:#ffffff;padding-bottom:8px;">Namaste {_html.escape(farmer_name)}, Order {_html.escape(oid)} Received!</td></tr>'
            f'<tr><td style="font-size:13px;color:#d4d4d8;padding-bottom:16px;">A customer has ordered fresh produce directly from your farm with <strong>0% middleman commission</strong>.</td></tr>'
            f'<tr><td><table width="100%" cellpadding="0" cellspacing="0" style="background:#27272a;border-radius:8px;overflow:hidden;">{item_rows_html}</table></td></tr>'
            f'<tr><td style="padding:14px 0;font-size:14px;color:#ffffff;"><strong>Your Direct Payout:</strong> <span style="color:#4ade80;font-weight:800;">Rs.{payout:.2f}</span> ({_html.escape(pay_status)})</td></tr>'
            f'<tr><td style="font-size:13px;color:#d4d4d8;line-height:1.6;">'
            f'<strong>Customer:</strong> {_html.escape(buyer_name)} ({_html.escape(buyer_phone)})<br/>'
            f'<strong>Mode &amp; Slot:</strong> {_html.escape(delivery_mode.upper())} &bull; {_html.escape(delivery_slot)}<br/>'
            f'<strong>Address:</strong> {_html.escape(delivery_addr)}'
            f'</td></tr>'
            f'<tr><td style="font-size:12px;color:#a1a1aa;padding-top:16px;">Open <strong>Farmer Studio</strong> to mark Packed/Out for Delivery and enter the buyer&apos;s 4-digit Delivery OTP at handover to release escrow.</td></tr>'
            f'</table></body></html>'
        )
        if background_tasks is not None:
            background_tasks.add_task(_send_html_email, f_email, subject, plain, html_body)
        else:
            _send_html_email(f_email, subject, plain, html_body)
        notified.append(f_email)
    return notified


def notify_admin_event(
    background_tasks: Optional[BackgroundTasks],
    subject: str,
    title: str,
    lines: list,
    order: Optional[dict] = None,
    skip_email: str = "",
) -> None:
    admin_email = get_admin_email()
    if skip_email and skip_email.strip().lower() == admin_email:
        return
    plain_rows = "\n".join(f"{k}: {v}" for k, v in lines)
    html_rows = "".join(
        f'<tr><td style="padding:6px 10px;color:#a1a1aa;font-size:12px;border-bottom:1px solid #2e2e33;">{_html.escape(str(k))}</td>'
        f'<td style="padding:6px 10px;color:#ffffff;font-size:13px;font-weight:600;border-bottom:1px solid #2e2e33;">{_html.escape(str(v))}</td></tr>'
        for k, v in lines
    )
    plain = f"Krishi-Sarthi Admin Update — {title}\n\n{plain_rows}\n\nSupport: +91 6203295300 | {admin_email}"
    html_body = (
        f'<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#18181b;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#f4f4f5;">'
        f'<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#202024;border-radius:12px;padding:28px;">'
        f'<tr><td style="font-size:14px;font-weight:800;color:#4ade80;padding-bottom:8px;">Krishi-Sarthi Admin Live Update</td></tr>'
        f'<tr><td style="font-size:20px;font-weight:800;color:#ffffff;padding-bottom:14px;">{_html.escape(title)}</td></tr>'
        f'<tr><td><table width="100%" cellpadding="0" cellspacing="0" style="background:#27272a;border-radius:8px;overflow:hidden;">{html_rows}</table></td></tr>'
        f'<tr><td style="font-size:11px;color:#a1a1aa;padding-top:16px;">Automated platform audit alert sent to {_html.escape(admin_email)}</td></tr>'
        f'</table></body></html>'
    )
    if background_tasks is not None:
        background_tasks.add_task(_send_html_email, admin_email, subject, plain, html_body, order)
    else:
        _send_html_email(admin_email, subject, plain, html_body, order)

def build_otp_html(name: str, role: str, otp_code: str) -> str:
    return f"""<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#18181b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f4f4f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background-color:#202024;border-radius:12px;padding:32px;">
    <tr><td style="font-size:16px;font-weight:700;color:#4ade80;padding-bottom:16px;">Krishi-Sarthi Verification</td></tr>
    <tr><td style="font-size:22px;font-weight:700;color:#ffffff;padding-bottom:10px;">Your Login OTP Code</td></tr>
    <tr><td style="font-size:14px;color:#d4d4d8;padding-bottom:20px;">Namaste <strong>{name}</strong>, use this one-time password to sign in as <strong>{role.upper()}</strong>:</td></tr>
    <tr><td style="background-color:#27272a;border-radius:10px;padding:18px;text-align:center;font-size:32px;font-weight:800;letter-spacing:8px;color:#ffffff;">{otp_code}</td></tr>
    <tr><td style="font-size:12px;color:#a1a1aa;padding-top:20px;">Valid for 10 minutes. &copy; 2026 Krishi-Sarthi</td></tr>
  </table>
</body>
</html>"""

def build_order_receipt_html(order: dict) -> str:
    fulfillment_line = (
        f"Self-Pickup at Farm Gate ({order['farm_location']})"
        if order["delivery_mode"] == "pickup"
        else f"{order['logistics_partner']} &bull; Tracking: <strong>{order['tracking_id']}</strong>"
    )
    delivery_fee_text = "FREE (₹0.00)" if order["delivery_fee"] == 0 else f"₹{order['delivery_fee']:.2f}"
    pay_info = f"{order['payment_method']} ({order['payment_detail']})" if order.get("payment_detail") else order["payment_method"]

    return f"""<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#18181b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f4f4f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;margin:0 auto;background-color:#202024;border-radius:12px;padding:36px 32px;">
    <tr><td style="font-size:18px;font-weight:700;color:#ffffff;padding-bottom:20px;">Krishi-Sarthi &middot; Siddha-Vyapar</td></tr>
    <tr><td style="font-size:26px;font-weight:700;color:#ffffff;padding-bottom:12px;">Order Confirmed &middot; {order['order_id']}</td></tr>
    <tr><td style="font-size:14px;color:#d4d4d8;padding-bottom:24px;">Namaste <strong style="color:#ffffff;">{order['buyer_name']}</strong>, your direct farm order has been confirmed on <strong style="color:#ffffff;">{order['ordered_at']}</strong>.</td></tr>
    <tr>
      <td style="background-color:#27272a;border-radius:10px;padding:18px 20px;font-size:14px;line-height:1.85;color:#e4e4e7;">
        <div><strong>Item:</strong> {order['crop']} ({order['quantity_kg']} kg &times; ₹{order['price_per_kg']}/kg)</div>
        <div><strong>Farmer / Producer:</strong> {order['farmer']} ({order['farm_location']})</div>
        <div><strong>Fulfillment:</strong> {fulfillment_line}</div>
        <div><strong>Delivery Address:</strong> {order['buyer_address']}</div>
        <div><strong>Payment:</strong> {pay_info} &mdash; <span style="color:#4ade80;font-weight:700;">{order['payment_status']}</span></div>
        <div><strong>Transaction Ref:</strong> {order['txn_ref']}</div>
        {f'<div style="margin-top:8px;padding:10px 14px;background-color:#14532d;border-radius:8px;color:#bbf7d0;"><strong>Delivery Verification OTP:</strong> <span style="font-size:18px;letter-spacing:3px;color:#ffffff;font-weight:800;">{order["delivery_otp"]}</span><div style="font-size:11px;color:#dcfce7;">Share this 4-digit OTP only after inspecting produce at delivery or pickup.</div></div>' if order.get("delivery_otp") else ""}
        <div style="border-top:1px solid #3f3f46;margin-top:12px;padding-top:12px;">
          <div>Produce Subtotal: ₹{order['crop_total']:.2f}</div>
          <div>Delivery Charges: {delivery_fee_text}</div>
          <div style="font-size:18px;font-weight:800;color:#4ade80;margin-top:4px;">Total Paid / Payable: ₹{order['grand_total']:.2f}</div>
          <div style="font-size:12px;color:#fb923c;">You saved ₹{order['customer_savings']:.2f} compared to local retail markets</div>
        </div>
      </td>
    </tr>
    <tr><td style="border-top:1px dashed #3f3f46;margin-top:24px;padding-top:20px;font-size:13px;color:#a1a1aa;">&copy; 2026 Krishi-Sarthi &middot; Direct Farm-to-Home Commerce</td></tr>
  </table>
</body>
</html>"""

def build_deal_alert_html(customer_name: str, deals: list) -> str:
    rows_html = ""
    for d in deals:
        badge = "ORGANIC &bull; " if d.get("organic") else "FARM DIRECT &bull; "
        rows_html += f"""
        <div style="background-color:#27272a;border-radius:10px;padding:14px 16px;margin-bottom:12px;border-left:4px solid #22c55e;">
          <div style="font-size:11px;font-weight:700;color:#4ade80;letter-spacing:0.5px;">{badge}{d['discount_pct']}% CHEAPER THAN USUAL MANDI / RETAIL</div>
          <div style="font-size:17px;font-weight:700;color:#ffffff;margin-top:2px;">{d['crop']} &mdash; ₹{d['price_per_kg']}/kg <span style="font-size:13px;color:#a1a1aa;text-decoration:line-through;">₹{d['usual_price']}/kg</span></div>
          <div style="font-size:13px;color:#d4d4d8;margin-top:4px;">Farmer: {d['farmer']} ({d['location']}) &bull; {d['quantity_kg']} kg fresh stock</div>
        </div>"""

    return f"""<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#18181b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f4f4f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;margin:0 auto;background-color:#202024;border-radius:12px;padding:36px 32px;">
    <tr><td style="font-size:18px;font-weight:700;color:#ffffff;padding-bottom:20px;">Krishi-Sarthi &middot; Today's Harvest Price Drops</td></tr>
    <tr><td style="font-size:24px;font-weight:700;color:#ffffff;padding-bottom:12px;">Today's Organic Tomato & Produce are Cheaper Than Usual!</td></tr>
    <tr><td style="font-size:14px;color:#d4d4d8;padding-bottom:20px;">Namaste <strong style="color:#ffffff;">{customer_name}</strong>, fresh harvests just arrived on Siddha-Vyapar below regular market prices:</td></tr>
    <tr><td>{rows_html}</td></tr>
    <tr><td style="border-top:1px dashed #3f3f46;margin-top:24px;padding-top:20px;font-size:13px;color:#a1a1aa;">&copy; 2026 Krishi-Sarthi</td></tr>
  </table>
</body>
</html>"""

# ---------------------------------------------------------------------------
# API ROUTES
# ---------------------------------------------------------------------------
@app.get("/healthz")
def healthz():
    return {
        "status": "healthy",
        "version": "4.0.0",
        "db": "postgresql" if db.is_postgres_mode() else "sqlite",
        "email": is_email_configured(),
    }


@app.get("/")
def root():
    cached = cache.get_json("listings:all:0")
    total = len(cached) if cached is not None else len(db.get_listings())
    return {"status": "ok", "service": "Krishi-Sarthi API", "total_listings": total}


@app.get("/api/health")
def health_check():
    return {"status": "healthy", "service": "Krishi-Sarthi API", "cache": cache.backend_name}


@app.get("/api/metrics")
def api_metrics():
    return {"status": "ok", **latency_monitor.snapshot()}


@app.get("/api/schemes")
def get_schemes():
    return {"schemes": SCHEMES_DB}


@app.get("/api/listings")
def get_listings(
    organic_only: bool = False,
    page: int = 1,
    limit: Optional[int] = None,
    search: str = "",
):
    cache_key = f"listings:all:{1 if organic_only else 0}"
    items = cache.get_json(cache_key)
    if items is None:
        items = db.get_listings(organic_only=organic_only)
        cache.set_json(cache_key, items, ttl_seconds=60)
    if search.strip():
        q = search.strip().lower()
        items = [
            it for it in items
            if q in str(it.get("crop", "")).lower()
            or q in str(it.get("location", "")).lower()
            or q in str(it.get("farmer", "")).lower()
        ]
    total = len(items)
    if limit is not None and limit > 0:
        safe_page = max(1, page)
        start = (safe_page - 1) * limit
        paged = items[start : start + limit]
        return {"listings": paged, "total": total, "page": safe_page, "limit": limit, "has_more": (start + limit) < total}
    return {"listings": items, "total": total}

@app.post("/api/listings")
def create_listing(
    item: ListingCreate,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.require_roles("farmer", "admin")),
):
    safe_img = (item.image_url or "").strip()
    if len(safe_img) > 450_000:
        raise HTTPException(status_code=413, detail="Uploaded crop photo is too large (max ~350 KB after compression).")
    created = db.insert_listing(
        {
            "farmer": item.farmer,
            "crop": item.crop,
            "price_per_kg": item.price_per_kg,
            "quantity_kg": item.quantity_kg,
            "location": item.location,
            "distance_km": 10.0,
            "organic": item.organic,
            "image_url": safe_img if safe_img else _resolve_image(item.crop),
            "owner_email": user.get("email", ""),
            "bio_inputs": item.bio_inputs,
        }
    )
    cache.delete_prefix("listings:")
    notify_admin_event(
        background_tasks,
        subject=f"[New Harvest] {created['crop']} listed by {created['farmer']}",
        title="New Crop Listing Published",
        lines=[
            ("Crop", created["crop"]),
            ("Farmer", f"{created['farmer']} ({user.get('email', '')})"),
            ("Price & Stock", f"Rs.{created['price_per_kg']}/kg • {created['quantity_kg']} kg"),
            ("Location", created["location"]),
            ("Organic", "Yes" if created.get("organic") else "No"),
        ],
    )
    return {"listing": created}


class OAuthLoginRequest(BaseModel):
    provider: str  # "google" or "facebook"
    role: str = "customer"
    name: str = ""
    email: str = ""
    phone: str = ""
    id_token: Optional[str] = ""
    referral_code: str = ""


@app.post("/api/oauth-login")
def oauth_login(req: OAuthLoginRequest, response: Response, background_tasks: BackgroundTasks):
    provider_clean = (req.provider or "google").strip().lower()
    role_clean = req.role if req.role in {"customer", "farmer", "admin"} else "customer"
    name_clean = (req.name or "").strip()
    email_clean = (req.email or "").strip().lower()

    if provider_clean == "google" and req.id_token:
        import json as _json
        import urllib.request

        try:
            url = f"https://oauth2.googleapis.com/tokeninfo?id_token={req.id_token}"
            with urllib.request.urlopen(url, timeout=6) as resp:
                info = _json.loads(resp.read().decode())
        except Exception as e:
            raise HTTPException(status_code=401, detail=f"Invalid Google token: {e}")

        google_cid = os.getenv("GOOGLE_CLIENT_ID", "").strip()
        if google_cid and info.get("aud") != google_cid:
            raise HTTPException(status_code=401, detail="Google token audience mismatch.")
        if info.get("email"):
            email_clean = info["email"].strip().lower()
        if info.get("name"):
            name_clean = info["name"].strip()

    if not email_clean or "@" not in email_clean:
        raise HTTPException(status_code=400, detail="Verified email is required for OAuth login.")
    auth_deps.assert_admin_allowed(email_clean, role_clean)

    is_new_user = not db.user_exists(email_clean)
    user_obj = db.upsert_oauth_user(
        email=email_clean,
        name=name_clean or email_clean.split("@")[0],
        phone=(req.phone or "").strip(),
        role=role_clean,
        provider=provider_clean,
    )
    referral_applied = None
    if is_new_user:
        if (req.referral_code or "").strip():
            referral_applied = db.apply_referral_for_new_user(email_clean, req.referral_code)
        cache.delete_prefix("listings:")
    notify_admin_event(
            background_tasks,
            subject=f"[New Account] {user_obj['name']} joined via {provider_clean.title()}",
            title="New User Registered (OAuth)",
            lines=[
                ("Name", user_obj["name"]),
                ("Email", user_obj["email"]),
                ("Role", user_obj["role"]),
                ("Provider", provider_clean),
                ("Referral Applied", f"{referral_applied['code']} (Inviter: {referral_applied['referrer_email']})" if referral_applied else "None"),
            ],
        )
    token = issue_token(user_obj)
    auth_deps.set_session_cookie(response, token)
    return {
        "verified": True,
        "provider": provider_clean,
        "is_new_user": is_new_user,
        "referral_applied": referral_applied,
        "token": token,
        "user": {**user_obj, "is_owner_admin": auth_deps.is_admin_email(email_clean)},
    }


class RegisterRequest(BaseModel):
    name: str
    email: str
    phone: str = ""
    password: str
    role: str = "customer"
    referral_code: str = ""


@app.post("/api/register")
def register_user(req: RegisterRequest, response: Response, background_tasks: BackgroundTasks):
    email_clean = (req.email or "").strip().lower()
    name_clean = (req.name or "").strip()
    if not name_clean:
        raise HTTPException(status_code=400, detail="Please enter your full name.")
    if not email_clean or "@" not in email_clean:
        raise HTTPException(status_code=400, detail="Enter a valid email address.")
    if len((req.password or "").strip()) < 4:
        raise HTTPException(status_code=400, detail="Password must be at least 4 characters.")
    role_clean = req.role if req.role in {"customer", "farmer", "admin"} else "customer"
    auth_deps.assert_admin_allowed(email_clean, role_clean)
    is_new_account = not db.user_exists(email_clean)
    try:
        user_obj = db.register_password_user(
            email=email_clean,
            password=req.password.strip(),
            name=name_clean,
            phone=(req.phone or "").strip(),
            role=role_clean,
        )
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))
    referral_applied = None
    if is_new_account and (req.referral_code or "").strip():
        referral_applied = db.apply_referral_for_new_user(email_clean, req.referral_code)
    cache.delete_prefix("listings:")
    notify_admin_event(
        background_tasks,
        subject=f"[New Account] {user_obj['name']} ({user_obj['role']})",
        title="New User Account Created",
        lines=[
            ("Name", user_obj["name"]),
            ("Email", user_obj["email"]),
            ("Phone", user_obj.get("phone") or "Not provided"),
            ("Role", user_obj["role"]),
            ("Welcome Bonus", "Rs.40 Krishi Cash (Referral)" if referral_applied else "Rs.25 Krishi Cash"),
            ("Referral Inviter", referral_applied["referrer_email"] if referral_applied else "None"),
        ],
    )
    token = issue_token(user_obj)
    auth_deps.set_session_cookie(response, token)
    return {
        "verified": True,
        "referral_applied": referral_applied,
        "token": token,
        "user": {**user_obj, "is_owner_admin": auth_deps.is_admin_email(email_clean)},
    }


@app.get("/api/referral/validate")
def validate_referral_code(code: str = ""):
    ref = db.find_referrer_by_code(code)
    if not ref:
        return {"valid": False, "referrer_name": "", "code": (code or "").strip().upper()}
    return {
        "valid": True,
        "referrer_name": ref.get("name") or ref.get("email", "").split("@")[0],
        "code": ref.get("referral_code", ""),
    }


class PasswordLoginRequest(BaseModel):
    name: str = ""
    email: str
    phone: str = ""
    password: str
    role: str = "customer"


class CheckEmailRequest(BaseModel):
    email: str


@app.post("/api/auth/check-email")
def check_email_status(req: CheckEmailRequest):
    email_clean = _parse_otp_email(req.email)
    if not email_clean:
        raise HTTPException(status_code=400, detail="Enter a valid email address.")
    user = db.get_user_basic(email_clean)
    return {
        "exists": user is not None,
        "has_password": bool(user and user.get("has_password")),
        "name": (user or {}).get("name", ""),
        "role": (user or {}).get("role", "customer"),
    }


@app.post("/api/password-login")
def password_login(req: PasswordLoginRequest, response: Response):
    email_clean = (req.email or "").strip().lower()
    if not email_clean or "@" not in email_clean:
        raise HTTPException(status_code=400, detail="Enter a valid email address.")
    if len((req.password or "").strip()) < 4:
        raise HTTPException(status_code=400, detail="Password must be at least 4 characters.")
    role_clean = req.role if req.role in {"customer", "farmer", "admin"} else "customer"
    auth_deps.assert_admin_allowed(email_clean, role_clean)
    try:
        user_obj = db.verify_password_user(
            email=email_clean,
            password=req.password.strip(),
            role=role_clean,
        )
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=401, detail=str(e))
    token = issue_token(user_obj)
    auth_deps.set_session_cookie(response, token)
    return {
        "verified": True,
        "token": token,
        "user": {**user_obj, "is_owner_admin": auth_deps.is_admin_email(email_clean)},
    }


@app.post("/api/logout")
def logout_session(response: Response):
    auth_deps.clear_session_cookie(response)
    return {"ok": True, "message": "Signed out cleanly"}


@app.get("/api/orders")
def list_orders(email: str = "", user: dict = Depends(auth_deps.get_current_user)):
    role = (user.get("role") or "customer").lower()
    if role == "admin":
        return {"orders": db.get_orders(email=email)}
    return {"orders": db.get_orders(email=user["email"])}


@app.post("/api/orders")
def place_order(
    order: OrderCreate,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.get_current_user),
    idempotency_key: Optional[str] = Header(default=None),
):
    if idempotency_key:
        cached_resp = idempotency_store.get(f"order:{user.get('email', '')}", idempotency_key)
        if cached_resp is not None:
            return cached_resp
    smtp_ready = is_email_configured()
    buyer_email_clean = (user.get("email") or order.buyer_email or "").strip().lower()
    has_email = bool(buyer_email_clean and "@" in buyer_email_clean)

    credits_used = 0.0
    if order.use_harit_credits and buyer_email_clean:
        profile = db_extras.get_user_profile(buyer_email_clean)
        credits_used = min(float(profile.get("harit_credits", 0) or 0), 30.0)

    def build_order(listing: dict, order_num: int) -> dict:
        crop_total = round(order.quantity_kg * listing["price_per_kg"], 2)
        retail_benchmark_kg = round(listing["price_per_kg"] * 1.28, 2)
        retail_total = round(order.quantity_kg * retail_benchmark_kg, 2)

        if order.delivery_mode == "delivery":
            from services import logistics
            resolved_addr_check = (order.delivery_address or order.buyer_address or "").strip()
            rad = logistics.validate_delivery_radius(
                listing["location"],
                resolved_addr_check,
                float(listing.get("distance_km") or 10.0),
            )
            if not rad["allowed"]:
                raise ValueError(rad["reason"])
            partner = "Porter Mini-Tempo" if order.quantity_kg > 50 else "Rapido Parcel / Hyperlocal EV"
            delivery_fee = round(45.0 + (listing["distance_km"] * 4.5), 2)
            tracking_id = f"PRT-{random.randint(10000000, 99999999)}"
        else:
            partner = "Self-Pickup at Farm Gate"
            delivery_fee = 0.0
            tracking_id = f"PKP-{random.randint(100000, 999999)}"

        applied_credits = round(min(credits_used, crop_total * 0.2), 2)
        grand_total = round(max(0.0, crop_total + delivery_fee - applied_credits), 2)
        customer_savings = round(max(0.0, retail_total - grand_total), 2)
        ist = timezone(timedelta(hours=5, minutes=30))
        ordered_at = datetime.now(ist).strftime("%d %b %Y, %I:%M %p IST")
        txn_ref = order.razorpay_payment_id or f"TXN{random.randint(100000000, 999999999)}"
        resolved_address = (order.delivery_address or order.buyer_address or "").strip()
        if order.delivery_mode != "delivery" or not resolved_address:
            resolved_address = f"Self-Pickup at Farm Gate ({listing['location']})"

        return {
            "order_id": f"KS-ORD-{order_num}",
            "ordered_at": ordered_at,
            "txn_ref": txn_ref,
            "crop": listing["crop"],
            "image_url": listing.get("image_url", ""),
            "farmer": listing["farmer"],
            "farm_location": listing["location"],
            "buyer_name": order.buyer_name,
            "buyer_email": buyer_email_clean,
            "buyer_phone": order.buyer_phone,
            "buyer_address": resolved_address,
            "delivery_address": resolved_address,
            "quantity_kg": order.quantity_kg,
            "price_per_kg": listing["price_per_kg"],
            "crop_total": crop_total,
            "crop_subtotal": crop_total,
            "delivery_mode": order.delivery_mode,
            "logistics_partner": partner,
            "tracking_id": tracking_id,
            "delivery_fee": delivery_fee,
            "grand_total": grand_total,
            "customer_savings": customer_savings,
            "payment_method": order.payment_method,
            "payment_detail": order.payment_detail,
            "payment_status": "PAID" if order.payment_method != "COD" else "PAY ON DELIVERY / PICKUP",
            "order_status": "Confirmed & Packed",
            "email_sent": bool(smtp_ready and has_email),
            "delivery_slot": order.delivery_slot or "Dawn Harvest (6 AM - 9 AM)",
            "delivery_otp": f"{random.randint(1000, 9999)}",
            "escrow_status": "HELD",
            "tracking_stage": "confirmed",
            "food_miles_saved_km": round(max(12.0, 260.0 - float(listing.get("distance_km", 10))), 1),
            "harit_credits_used": applied_credits,
            "harit_credits_earned": 15.0 if order.crate_return else 5.0,
            "crate_return": order.crate_return,
            "razorpay_order_id": order.razorpay_order_id,
            "razorpay_payment_id": order.razorpay_payment_id,
        }

    try:
        new_order, remaining_kg = db.decrement_stock_and_insert_order(
            order.listing_id, order.quantity_kg, build_order
        )
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    if new_order["email_sent"]:
        subject = f"Order Confirmed ({new_order['order_id']}) - {new_order['crop']} ({new_order['quantity_kg']} kg)"
        plain = (
            f"Order Confirmed: {new_order['order_id']}\n"
            f"Delivery Verification OTP: {new_order['delivery_otp']}\n"
            f"Item: {new_order['crop']} ({new_order['quantity_kg']} kg x Rs.{new_order['price_per_kg']}/kg)\n"
            f"Farmer: {new_order['farmer']} ({new_order['farm_location']})\n"
            f"Fulfillment: {new_order['logistics_partner']} ({new_order['tracking_id']})\n"
            f"Payment: {new_order['payment_method']} - {new_order['payment_status']}\n"
            f"Total: Rs.{new_order['grand_total']:.2f}"
        )
        background_tasks.add_task(
            _send_html_email,
            new_order["buyer_email"],
            subject,
            plain,
            build_order_receipt_html(new_order),
            new_order,
        )

    notify_farmers_new_order(background_tasks, new_order, listing_id=order.listing_id)

    cache.delete_prefix("listings:")
    notify_admin_event(
        background_tasks,
        subject=f"[New Order] {new_order['order_id']} • Rs.{new_order['grand_total']:.2f} ({new_order['crop']})",
        title=f"New Order Placed: {new_order['order_id']}",
        lines=[
            ("Customer", f"{new_order['buyer_name']} ({new_order.get('buyer_phone', '')} / {new_order.get('buyer_email', '')})"),
            ("Produce", f"{new_order['crop']} ({new_order['quantity_kg']} kg)"),
            ("Farmer", f"{new_order['farmer']} ({new_order['farm_location']})"),
            ("Total & Method", f"Rs.{new_order['grand_total']:.2f} via {new_order['payment_method']}"),
            ("Delivery Address", new_order.get("delivery_address", "")),
        ],
        order=new_order,
        skip_email=new_order.get("buyer_email", "") if new_order.get("email_sent") else "",
    )

    result_payload = {"order": new_order, "remaining_kg": remaining_kg}
    if idempotency_key:
        idempotency_store.set(f"order:{user.get('email', '')}", idempotency_key, result_payload)
    return result_payload

@app.post("/api/deal-alert")
def trigger_deal_alert(req: DealAlertRequest, background_tasks: BackgroundTasks):
    recipient = (req.email or "krishisarthii@gmail.com").strip().lower()
    if "@" not in recipient:
        raise HTTPException(status_code=400, detail="Valid customer email is required.")

    all_listings = db.get_listings()
    deals = []
    ordered_items = sorted(
        all_listings,
        key=lambda x: (0 if "tomato" in x["crop"].lower() else 1, -int(bool(x.get("organic")))),
    )
    for item in ordered_items:
        if item.get("quantity_kg", 0) > 0:
            usual = round(item["price_per_kg"] * 1.32)
            disc = round(((usual - item["price_per_kg"]) / usual) * 100)
            deals.append({
                "crop": item["crop"],
                "price_per_kg": item["price_per_kg"],
                "usual_price": usual,
                "discount_pct": disc,
                "farmer": item["farmer"],
                "location": item["location"],
                "quantity_kg": item["quantity_kg"],
                "organic": item.get("organic", False),
            })

    top_deals = deals[:4]
    lead_crop = top_deals[0]["crop"] if top_deals else "Organic Heirloom Tomato"
    subject = f"Price Drop Alert: Today {lead_crop} & Village Harvests are Cheaper Than Usual!"
    plain = f"Namaste {req.name}, today {lead_crop} and fresh farm produce are available below usual market rates on Krishi-Sarthi."

    smtp_ready = is_email_configured()
    if smtp_ready:
        background_tasks.add_task(
            _send_html_email,
            recipient,
            subject,
            plain,
            build_deal_alert_html(req.name or "Customer", top_deals),
        )

    return {
        "sent": True,
        "email_dispatched": smtp_ready,
        "deals_count": len(top_deals),
        "lead_deal": f"{lead_crop} at ₹{top_deals[0]['price_per_kg']}/kg ({top_deals[0]['discount_pct']}% off)" if top_deals else "",
        "recipient": recipient,
    }

@app.post("/api/vani-advisor", dependencies=[Depends(auth_deps.rate_limit("vani", 40, 60))])
def vani_advisor(req: VaniRequest):
    code = (req.language or "en").strip().lower()
    mapped_lang = LANG_CODE_MAP.get(code, "English")
    try:
        result = krishi_graph.invoke(
            {
                "query": req.query,
                "language": mapped_lang,
                "selected_agent": req.agent or "auto",
                "context_data": req.context_data or f"Requested locale code: {req.language}",
                "response": "",
            }
        )
        advice_text = (result.get("response") or "").strip()
        if advice_text:
            return {"advice": advice_text, "agent": result.get("selected_agent", "vani")}
    except Exception as e:
        print(f"[Vani LangGraph Fallback] {e}")

    return {
        "advice": (
            f"Mandi Advisory for '{req.query}':\n"
            "1. Direct-to-consumer pricing on Siddha-Vyapar yields 22%-30% higher net realization than local APMC commission agents.\n"
            "2. Grade produce by size and moisture before dispatch; certified organic lots command a Rs.6-Rs.15/kg premium.\n"
            "3. Bundle orders above 50 kg on Porter Mini-Tempo to cut per-kg transport cost by 40%."
        ),
        "agent": "fallback",
    }


@app.post("/api/translate", dependencies=[Depends(auth_deps.rate_limit("translate", 180, 60))])
def api_translate(req: TranslateRequest):
    translated = translate_texts_batch(req.texts, req.language)
    return {"language": req.language, "translations": translated}


_TTS_LANG_MAP = {
    "en": "en",
    "hi": "hi",
    "mai": "hi",
    "bho": "hi",
    "bn": "bn",
    "mr": "mr",
    "gu": "gu",
    "pa": "pa",
    "ta": "ta",
    "te": "te",
    "kn": "kn",
    "ml": "ml",
    "or": "hi",
    "as": "bn",
}


def _split_tts_chunks(text: str, limit: int = 175) -> list[str]:
    clean = re.sub(r"[#*`_~>|]+", " ", text or "")
    clean = re.sub(r"\s+", " ", clean).strip()[:1200]
    if not clean:
        return []
    chunks = []
    while clean:
        if len(clean) <= limit:
            chunks.append(clean)
            break
        window = clean[:limit]
        split_at = max(
            window.rfind("। "),
            window.rfind(". "),
            window.rfind("! "),
            window.rfind("? "),
            window.rfind(", "),
            window.rfind(" "),
        )
        if split_at < 30:
            split_at = limit
        chunk = clean[: split_at + 1].strip()
        if chunk:
            chunks.append(chunk)
        clean = clean[split_at + 1 :].strip()
    return chunks


def _fetch_tts_mp3(text: str, language_code: str) -> bytes:
    tl = _TTS_LANG_MAP.get((language_code or "en").strip().lower(), "en")
    chunks = _split_tts_chunks(text)
    if not chunks:
        raise ValueError("Empty text for speech synthesis")
    audio_parts = []
    for chunk in chunks:
        r = requests.get(
            "https://translate.google.com/translate_tts",
            params={"ie": "UTF-8", "client": "tw-ob", "tl": tl, "q": chunk},
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=10,
        )
        if r.status_code != 200 or not r.content:
            raise RuntimeError(f"TTS provider returned HTTP {r.status_code}")
        audio_parts.append(r.content)
    return b"".join(audio_parts)


@app.post("/api/voice-transcribe", dependencies=[Depends(auth_deps.rate_limit("stt", 30, 60))])
async def api_voice_transcribe(
    file: UploadFile = File(...),
    language: str = Form("en"),
):
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="No audio recorded. Please speak clearly and try again.")
    if len(audio_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Audio recording too large (max 10 MB).")
    try:
        text = transcribe_audio_bytes(
            audio_bytes=audio_bytes,
            filename=file.filename or "voice.webm",
            content_type=file.content_type or "audio/webm",
            language_code=language,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Voice transcription error: {exc}")
    if not text:
        raise HTTPException(status_code=422, detail="Could not hear clear speech. Please speak closer to the mic.")
    return {"text": text, "language": language}


@app.post("/api/tts")
def api_tts(req: TTSRequest):
    try:
        mp3_bytes = _fetch_tts_mp3(req.text, req.language)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Text-to-speech unavailable: {exc}")
    return Response(content=mp3_bytes, media_type="audio/mpeg")


@app.get("/api/mandi-comparison")
def api_mandi_comparison(crop: str = "paddy", quantity_qtl: float = 10.0):
    return get_mandi_comparison(crop, quantity_qtl)


@app.post("/api/crop-plan")
def api_crop_plan(req: CropPlanRequest):
    weather = fetch_village_weather(req.location)
    base_plan = recommend_crop_plan(req.soil_type, req.land_acres, req.water_access, req.climate)
    base_plan = (
        f"{base_plan}\n"
        f"Live Weather ({weather['location']}): {weather['current']['temp_c']}C, "
        f"Humidity {weather['current']['humidity_pct']}% — {weather['spray_advisory']}"
    )
    code = (req.language or "en").strip().lower()
    if code != "en":
        translated = translate_texts_batch([base_plan], code)
        if translated and translated[0]:
            base_plan = translated[0]
    return {"plan": base_plan, "soil_type": req.soil_type, "land_acres": req.land_acres, "weather": weather}


@app.get("/api/support-tickets")
def api_list_support_tickets(user: dict = Depends(auth_deps.require_roles("admin"))):
    return {"tickets": db.get_support_tickets()}


@app.post("/api/support-tickets")
def api_create_support_ticket(req: SupportTicketRequest, background_tasks: BackgroundTasks):
    ticket_id = f"KS-HELP-{random.randint(100000, 999999)}"
    ticket = {
        "ticket_id": ticket_id,
        "name": req.name.strip(),
        "contact": req.phone_or_email.strip(),
        "category": req.category.strip(),
        "subject": req.subject.strip(),
        "description": req.description.strip(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    db.insert_support_ticket(ticket)

    support_email = os.getenv("SUPPORT_EMAIL", "krishisarthii@gmail.com").strip()
    plain = (
        f"New Krishi-Sarthi Support Ticket: {ticket_id}\n"
        f"From: {ticket['name']} ({ticket['contact']})\n"
        f"Category: {ticket['category']}\n"
        f"Subject: {ticket['subject']}\n\n"
        f"{ticket['description']}"
    )
    html = (
        f"<h3>New Support Ticket: {ticket_id}</h3>"
        f"<p><b>From:</b> {ticket['name']} ({ticket['contact']})</p>"
        f"<p><b>Category:</b> {ticket['category']}</p>"
        f"<p><b>Subject:</b> {ticket['subject']}</p>"
        f"<p><b>Message:</b><br/>{ticket['description']}</p>"
    )
    background_tasks.add_task(
        _send_html_email,
        support_email,
        f"[{ticket_id}] {ticket['category']} - {ticket['subject'] or ticket['name']}",
        plain,
        html,
    )
    customer_email = ticket["contact"].strip().lower()
    if "@" in customer_email and "." in customer_email.split("@")[-1]:
        background_tasks.add_task(
            _send_html_email,
            customer_email,
            f"[{ticket_id}] We Received Your Krishi-Sarthi Support Request",
            f"Namaste {ticket['name']},\n\nYour support ticket {ticket_id} ({ticket['category']}) has been recorded. Our team will update you on this email.",
            f"<h3>Support Request Received: {ticket_id}</h3><p>Namaste {ticket['name']}, we received your message and will email you updates when status changes.</p>",
        )
    return {"ticket_id": ticket_id, "status": "recorded"}


def _parse_otp_email(raw_val: str) -> Optional[str]:
    val = (raw_val or "").strip().lower()
    if re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", val):
        return val
    return None


@app.post("/api/send-otp", dependencies=[Depends(auth_deps.rate_limit("otp", 20, 60))])
def api_send_otp(req: SendOtpRequest):
    raw_target = req.email or req.identifier or ""
    norm = _parse_otp_email(raw_target)
    if not norm:
        raise HTTPException(status_code=400, detail="Enter a valid email address.")

    code = f"{random.randint(100000, 999999)}"
    role_clean = (req.role or "customer").strip().lower()
    auth_deps.assert_admin_allowed(norm, role_clean)
    name_clean = (req.name or "").strip()
    is_new_user = not db.user_exists(norm)
    expires_dt = datetime.now(timezone.utc) + timedelta(minutes=10)
    db.save_otp(norm, code, role_clean, name_clean, expires_dt.isoformat())
    OTP_STORE[norm] = {
        "otp": code,
        "role": role_clean,
        "name": name_clean,
        "attempts": 0,
        "expires": expires_dt,
    }

    sent = _send_html_email(
        norm,
        f"Krishi-Sarthi Login OTP: {code}",
        f"Your Krishi-Sarthi 6-digit login OTP is: {code}\nValid for 10 minutes.",
        build_otp_html(name_clean or "User", role_clean, code),
    )
    if sent:
        return {"status": "sent", "channel": "email", "is_new_user": is_new_user, "message": f"6-digit OTP sent to {norm}"}
    return {"status": "sent", "channel": "email", "is_new_user": is_new_user, "dev_otp": code, "message": f"OTP generated for {norm}"}


@app.post("/api/verify-otp")
def api_verify_otp(req: VerifyOtpRequest, response: Response, background_tasks: BackgroundTasks):
    raw_target = req.email or req.identifier or ""
    norm = _parse_otp_email(raw_target)
    if not norm:
        raise HTTPException(status_code=400, detail="Enter a valid email address.")

    rec = db.get_otp(norm)
    mem_rec = OTP_STORE.get(norm)
    entered = (req.otp or "").strip()
    if not rec and not mem_rec:
        raise HTTPException(status_code=400, detail="Incorrect or expired OTP. Please try again.")
    expires_dt = (mem_rec or {}).get("expires")
    if expires_dt is None and rec:
        expires_dt = datetime.fromisoformat(rec["expires_at"])
    if expires_dt and datetime.now(timezone.utc) > expires_dt:
        OTP_STORE.pop(norm, None)
        db.delete_otp(norm)
        raise HTTPException(status_code=400, detail="OTP expired. Please request a new OTP.")
    expected_otp = (rec or mem_rec)["otp"]
    if expected_otp != entered:
        attempts = db.increment_otp_attempts(norm)
        if attempts >= 5:
            OTP_STORE.pop(norm, None)
            db.delete_otp(norm)
            raise HTTPException(status_code=429, detail="Too many failed attempts. Please request a new OTP.")
        raise HTTPException(status_code=400, detail="Incorrect OTP. Please try again.")

    OTP_STORE.pop(norm, None)
    db.delete_otp(norm)
    rec = rec or mem_rec
    existing_user = db.get_user_basic(norm)
    is_new_user = existing_user is None
    role = (req.role or rec.get("role") or (existing_user or {}).get("role") or "customer").strip().lower()
    auth_deps.assert_admin_allowed(norm, role)
    req_name = (req.name or "").strip()
    rec_name = (rec.get("name") or "").strip()
    if req_name.lower() in {"user", ""}:
        req_name = ""
    if rec_name.lower() in {"user", ""}:
        rec_name = ""
    display_name = req_name or (existing_user or {}).get("name") or rec_name or ("Kisan Partner" if role == "farmer" else "Krishi Customer")
    phone_clean = (req.phone or (existing_user or {}).get("phone") or "").strip()
    user_obj = db.upsert_oauth_user(
        email=norm,
        name=display_name,
        phone=phone_clean,
        role=role,
        provider="otp",
    )
    referral_applied = None
    if is_new_user:
        if (req.referral_code or "").strip():
            referral_applied = db.apply_referral_for_new_user(norm, req.referral_code)
        cache.delete_prefix("listings:")
    notify_admin_event(
            background_tasks,
            subject=f"[New Account] {user_obj['name']} ({user_obj['role']}) via Email OTP",
            title="New User Account Created (OTP)",
            lines=[
                ("Name", user_obj["name"]),
                ("Email", user_obj["email"]),
                ("Phone", user_obj.get("phone") or "Not provided"),
                ("Role", user_obj["role"]),
                ("Welcome Bonus", "Rs.40 Krishi Cash (Referral)" if referral_applied else "Rs.25 Krishi Cash"),
                ("Referral Inviter", referral_applied["referrer_email"] if referral_applied else "None"),
            ],
        )
    token = issue_token(user_obj)
    auth_deps.set_session_cookie(response, token)
    return {
        "status": "verified",
        "is_new_user": is_new_user,
        "referral_applied": referral_applied,
        "token": token,
        "user": {**user_obj, "is_owner_admin": auth_deps.is_admin_email(norm)},
    }
