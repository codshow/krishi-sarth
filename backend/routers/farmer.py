import html
import os
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

import auth_deps
import db
import db_extras

router = APIRouter()


class ListingPatchRequest(BaseModel):
    price_per_kg: Optional[float] = None
    quantity_kg: Optional[float] = None
    paused: Optional[bool] = None


class OrderStageRequest(BaseModel):
    stage: str


class FarmerProfileRequest(BaseModel):
    farm_location: str = ""
    fpo_name: str = ""
    upi_payout_id: str = ""
    organic_cert_id: str = ""


class RfqCreateRequest(BaseModel):
    crop: str
    quantity_kg: float
    frequency: str = "weekly"
    delivery_city: str
    max_price_per_kg: float = 0.0
    notes: str = ""


class RfqBidRequest(BaseModel):
    price_per_kg: float
    delivery_days: int = 2
    note: str = ""


class GearCreateRequest(BaseModel):
    title: str
    category: str
    location: str
    rate_per_day: float
    specs: str = ""
    image_url: str = ""


class GearBookRequest(BaseModel):
    start_date: str
    days: int = 1


@router.patch("/api/listings/{listing_id}")
def api_patch_listing(
    listing_id: int,
    req: ListingPatchRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.require_roles("farmer", "admin")),
):
    is_admin = (user.get("role") or "").lower() == "admin"
    try:
        updated = db_extras.update_listing(
            listing_id=listing_id,
            farmer_email=user["email"],
            is_admin=is_admin,
            price_per_kg=req.price_per_kg,
            quantity_kg=req.quantity_kg,
            paused=req.paused,
        )
        import main
        main.notify_admin_event(
            background_tasks,
            subject=f"[Listing Updated] #{listing_id} {updated.get('crop', '')}",
            title=f"Harvest Listing #{listing_id} Updated",
            lines=[
                ("Farmer", f"{user.get('name') or user['email']} ({user['email']})"),
                ("Crop", updated.get("crop", "")),
                ("Price & Stock", f"Rs.{updated.get('price_per_kg', 0)}/kg • {updated.get('quantity_kg', 0)} kg"),
                ("Paused", "Yes" if updated.get("paused") else "No"),
            ],
        )
        return {"listing": updated}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))


@router.delete("/api/listings/{listing_id}")
def api_delete_listing(
    listing_id: int,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.require_roles("farmer", "admin")),
):
    is_admin = (user.get("role") or "").lower() == "admin"
    try:
        res = db_extras.delete_listing(listing_id, user["email"], is_admin=is_admin)
        import main
        main.notify_admin_event(
            background_tasks,
            subject=f"[Listing Removed] #{listing_id}",
            title=f"Harvest Listing #{listing_id} Deleted",
            lines=[
                ("Actor", f"{user.get('name') or user['email']} ({user['email']})"),
                ("Listing ID", str(listing_id)),
            ],
        )
        return res
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))


@router.get("/api/farmer/listings")
def api_farmer_listings(user: dict = Depends(auth_deps.require_roles("farmer", "admin"))):
    all_rows = db.get_listings(include_paused=True)
    em = user["email"].lower()
    nm = (user.get("name") or "").strip().lower()
    mine = [
        {**x, "is_mine": True}
        for x in all_rows
        if (x.get("owner_email") or "").lower() == em or (nm and nm == (x.get("farmer") or "").lower())
    ]
    preview = [{**x, "is_mine": False} for x in all_rows[:8]]
    return {"listings": mine if mine else preview, "mine_count": len(mine)}


@router.get("/api/farmer/orders")
def api_farmer_orders(user: dict = Depends(auth_deps.require_roles("farmer", "admin"))):
    return {"orders": db_extras.get_farmer_orders(user["email"], user.get("name", ""))}


def _build_delivery_otp_html(order: dict) -> str:
    oid = html.escape(order.get("order_id", ""))
    name = html.escape(order.get("buyer_name", "Customer"))
    crop = html.escape(order.get("crop", "Organic Produce"))
    status_lbl = html.escape(order.get("order_status", "Out for Delivery"))
    otp = html.escape(order.get("delivery_otp", ""))
    return f"""<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#18181b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f4f4f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background-color:#202024;border-radius:12px;padding:32px;">
    <tr><td style="font-size:17px;font-weight:700;color:#4ade80;padding-bottom:14px;">Krishi-Sarthi &middot; Escrow Delivery Protection</td></tr>
    <tr><td style="font-size:22px;font-weight:700;color:#ffffff;padding-bottom:10px;">Order {oid}: {status_lbl}</td></tr>
    <tr><td style="font-size:14px;color:#d4d4d8;padding-bottom:18px;">Namaste <strong style="color:#ffffff;">{name}</strong>, your order for <strong>{crop}</strong> is ready for handover. Share this 4-digit OTP with the farmer / delivery rider ONLY after inspecting your harvest:</td></tr>
    <tr><td style="background-color:#14532d;border:1px solid #22c55e;border-radius:10px;padding:18px;text-align:center;font-size:34px;font-weight:800;letter-spacing:8px;color:#ffffff;">{otp}</td></tr>
    <tr><td style="font-size:12px;color:#a1a1aa;padding-top:18px;">Once verified, escrow funds are released directly to the farmer. Support: +91 6203295300</td></tr>
  </table>
</body>
</html>"""


def _queue_delivery_otp_email(order: dict, background_tasks: BackgroundTasks) -> tuple[bool, str]:
    recipient = (order.get("buyer_email") or "").strip().lower()
    otp = (order.get("delivery_otp") or "").strip()
    import main
    smtp_ready = main.is_email_configured()
    has_email = "@" in recipient and "." in recipient.split("@")[-1]
    if has_email and otp:
        import main
        subject = f"[{order['order_id']}] {order['order_status']} - Delivery Verification OTP: {otp}"
        plain = (
            f"Namaste {order.get('buyer_name', 'Customer')},\n\n"
            f"Order {order['order_id']} ({order['crop']}) status: {order['order_status']}.\n"
            f"Your 4-digit Delivery Verification OTP is: {otp}\n\n"
            f"Share this code ONLY after inspecting your produce at delivery/pickup."
        )
        background_tasks.add_task(
            main._send_html_email,
            recipient,
            subject,
            plain,
            _build_delivery_otp_html(order),
        )
    return bool(has_email and otp and smtp_ready), (recipient if has_email else "")


@router.patch("/api/orders/{order_id}/status")
def api_update_order_status(
    order_id: str,
    req: OrderStageRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.require_roles("farmer", "admin")),
):
    try:
        updated = db_extras.update_order_tracking(order_id, req.stage)
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    email_notified = False
    recipient = ""
    if req.stage in {"packed", "picked_up", "out_for_delivery"}:
        email_notified, recipient = _queue_delivery_otp_email(updated, background_tasks)

    logistics_dispatch = None
    if req.stage == "packed" and (updated.get("delivery_mode") or "delivery") == "delivery" and not (updated.get("courier_order_id") or "").strip():
        from services import logistics
        farmer_info = db_extras.get_farmer_pickup_details(updated)
        logistics_dispatch = logistics.dispatch_shiprocket_order(updated, farmer_info=farmer_info)
        if logistics_dispatch.get("dispatched"):
            updated = db_extras.update_order_logistics(
                order_id,
                courier_order_id=logistics_dispatch.get("courier_order_id", ""),
                shipment_id=logistics_dispatch.get("shipment_id", ""),
                tracking_id=logistics_dispatch.get("tracking_id", ""),
                tracking_url=logistics_dispatch.get("tracking_url", ""),
                logistics_partner=logistics_dispatch.get("logistics_partner", ""),
                logistics_provider="shiprocket",
            ) or updated

    import main
    main.notify_admin_event(
        background_tasks,
        subject=f"[Order Stage] {order_id} -> {updated.get('order_status', req.stage)}",
        title=f"Order Tracking Updated: {order_id}",
        lines=[
            ("Order ID", order_id),
            ("New Stage", updated.get("order_status", req.stage)),
            ("Updated By", user.get("email", "")),
            ("Customer", f"{updated.get('buyer_name', '')} ({recipient or updated.get('buyer_email', '')})"),
            ("Logistics", f"{updated.get('logistics_partner', '')} ({updated.get('tracking_id', '')})"),
        ],
    )

    sanitized = dict(updated)
    sanitized.pop("delivery_otp", None)
    return {
        "order": sanitized,
        "email_notified": email_notified,
        "recipient": recipient,
        "logistics_dispatch": logistics_dispatch,
    }


@router.post("/api/orders/{order_id}/send-delivery-otp")
def api_send_delivery_otp(
    order_id: str,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.require_roles("farmer", "admin")),
):
    order = db_extras.get_order_by_id(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.get("tracking_stage") == "cancelled":
        raise HTTPException(status_code=400, detail="Order is cancelled")
    email_notified, recipient = _queue_delivery_otp_email(order, background_tasks)
    if not recipient:
        raise HTTPException(status_code=400, detail="Customer did not provide an email address on this order.")
    return {"sent": True, "email_notified": email_notified, "recipient": recipient}


@router.get("/api/farmer/ledger")
def api_farmer_ledger(user: dict = Depends(auth_deps.require_roles("farmer", "admin"))):
    return db_extras.get_farmer_ledger(user["email"], user.get("name", ""))


@router.get("/api/farmer/ledger/pdf")
def api_farmer_ledger_pdf(user: dict = Depends(auth_deps.require_roles("farmer", "admin"))):
    from fpdf import FPDF

    ledger = db_extras.get_farmer_ledger(user["email"], user.get("name", ""))

    def clean(val):
        return str(val or "").replace("₹", "Rs. ").encode("latin-1", "replace").decode("latin-1")

    pdf = FPDF()
    pdf.add_page()
    pdf.set_fill_color(27, 107, 58)
    pdf.rect(10, 10, 190, 24, style="F")
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_xy(15, 14)
    pdf.cell(180, 8, "Krishi-Sarthi Direct Khata Income Statement (KCC / Bank Proof)", ln=1)
    pdf.set_font("Helvetica", "", 9)
    pdf.set_x(15)
    pdf.cell(180, 6, f"Farmer: {clean(user.get('name'))} ({clean(user.get('email'))})  |  0% Middleman Commission", ln=1)

    pdf.ln(10)
    pdf.set_text_color(26, 31, 28)
    pdf.set_font("Helvetica", "B", 11)
    pdf.cell(95, 7, f"Gross Sales: Rs. {ledger['gross_earnings']:.2f}", ln=0)
    pdf.cell(95, 7, f"Middleman Fees Saved: Rs. {ledger['commission_saved']:.2f}", ln=1)
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(95, 6, f"Settled Payout: Rs. {ledger['settled_payout']:.2f}", ln=0)
    pdf.cell(95, 6, f"Escrow Held (Pending Delivery OTP): Rs. {ledger['escrow_held']:.2f}", ln=1)
    pdf.ln(5)

    pdf.set_fill_color(234, 245, 238)
    pdf.set_font("Helvetica", "B", 9)
    pdf.cell(35, 8, "Order ID", border=1, fill=True)
    pdf.cell(65, 8, "Produce", border=1, fill=True)
    pdf.cell(25, 8, "Qty (kg)", border=1, fill=True)
    pdf.cell(35, 8, "Net Payout", border=1, fill=True)
    pdf.cell(30, 8, "Status", border=1, fill=True, ln=1)

    pdf.set_font("Helvetica", "", 9)
    for row in ledger["transactions"][:30]:
        pdf.cell(35, 7, clean(row["order_id"]), border=1)
        pdf.cell(65, 7, clean(row["crop"])[:32], border=1)
        pdf.cell(25, 7, f"{row['quantity_kg']:g}", border=1)
        pdf.cell(35, 7, f"Rs. {row['net_payout_inr']:.2f}", border=1)
        pdf.cell(30, 7, clean(row["escrow_status"]), border=1, ln=1)

    out = pdf.output(dest="S")
    pdf_bytes = out.encode("latin-1") if isinstance(out, str) else bytes(out)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=Krishi-Sarthi_Khata_Statement.pdf"},
    )


@router.get("/api/farmer/pooling")
def api_farmer_pooling(user: dict = Depends(auth_deps.require_roles("farmer", "admin"))):
    listings = db.get_listings()
    groups: dict[str, dict] = {}
    for item in listings:
        parts = [p.strip() for p in (item.get("location") or "India").split(",")]
        hub = parts[1] if len(parts) > 1 else parts[0]
        g = groups.setdefault(hub, {"district": hub, "farmers": set(), "total_kg": 0.0, "crop_count": 0})
        g["farmers"].add(item["farmer"])
        g["total_kg"] += float(item.get("quantity_kg", 0))
        g["crop_count"] += 1
    clusters = [
        {
            "district": k,
            "partner_farmers": len(v["farmers"]),
            "pooled_kg": round(v["total_kg"], 1),
            "lots": v["crop_count"],
            "shared_vehicle": "Porter 750kg Mini-Tempo Shared Dispatch",
            "freight_saving_pct": 48 if len(v["farmers"]) > 1 else 15,
        }
        for k, v in sorted(groups.items(), key=lambda kv: -kv[1]["total_kg"])[:10]
    ]
    return {"clusters": clusters}


@router.get("/api/farmer/price-suggest")
def api_farmer_price_suggest(crop: str = "Tomato"):
    low = (crop or "tomato").strip().lower()
    listings = [x for x in db.get_listings() if low in x["crop"].lower()]
    if listings:
        avg_org = [x["price_per_kg"] for x in listings if x.get("organic")]
        avg_gen = [x["price_per_kg"] for x in listings if not x.get("organic")]
        base_gen = round(sum(avg_gen) / len(avg_gen), 1) if avg_gen else round(sum(x["price_per_kg"] for x in listings) / len(listings) * 0.78, 1)
        rec_org = round(sum(avg_org) / len(avg_org), 1) if avg_org else round(base_gen * 1.28, 1)
    else:
        base_gen = 32.0
        rec_org = 42.0
    apmc_net = round(base_gen * 0.76, 1)
    return {
        "crop": crop,
        "apmc_net_kg": apmc_net,
        "suggested_general_kg": base_gen,
        "suggested_organic_kg": rec_org,
        "uplift_pct": round(((rec_org - apmc_net) / max(1.0, apmc_net)) * 100),
    }


@router.post("/api/farmer/profile")
def api_update_farmer_profile(
    req: FarmerProfileRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.require_roles("farmer", "admin")),
):
    profile = db_extras.update_farmer_profile(
        email=user["email"],
        farm_location=req.farm_location,
        fpo_name=req.fpo_name,
        upi_payout_id=req.upi_payout_id,
        organic_cert_id=req.organic_cert_id,
    )
    import main
    main.notify_admin_event(
        background_tasks,
        subject=f"[Farmer KYC Update] {user.get('name', user['email'])}",
        title="Farmer KYC / Payout Details Updated",
        lines=[
            ("Farmer", f"{user.get('name', '')} ({user['email']})"),
            ("Farm Location", req.farm_location),
            ("FPO Name", req.fpo_name or "N/A"),
            ("Organic Cert ID", req.organic_cert_id or "N/A"),
            ("UPI Payout ID", req.upi_payout_id or "N/A"),
        ],
    )
    return {"profile": profile}


@router.get("/api/rfqs")
def api_list_rfqs():
    return {"rfqs": db_extras.list_rfqs()}


@router.post("/api/rfqs")
def api_create_rfq(
    req: RfqCreateRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.get_current_user),
):
    rfq = db_extras.create_rfq(
        buyer_email=user["email"],
        buyer_name=user.get("name") or user["email"],
        crop=req.crop,
        quantity_kg=req.quantity_kg,
        frequency=req.frequency,
        delivery_city=req.delivery_city,
        max_price_per_kg=req.max_price_per_kg,
        notes=req.notes,
    )
    import main
    main.notify_admin_event(
        background_tasks,
        subject=f"[B2B Bulk RFQ] {req.crop} ({req.quantity_kg} kg) • {req.delivery_city}",
        title="New Institutional Bulk RFQ Posted",
        lines=[
            ("Buyer", f"{user.get('name') or user['email']} ({user['email']})"),
            ("Crop & Quantity", f"{req.crop} • {req.quantity_kg} kg ({req.frequency})"),
            ("City & Target", f"{req.delivery_city} • Max Rs.{req.max_price_per_kg}/kg"),
        ],
    )
    return {"rfq": rfq}


@router.post("/api/rfqs/{rfq_id}/bids")
def api_bid_rfq(
    rfq_id: int,
    req: RfqBidRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.require_roles("farmer", "admin")),
):
    try:
        bid = db_extras.add_rfq_bid(
            rfq_id=rfq_id,
            farmer_email=user["email"],
            farmer_name=user.get("name") or user["email"],
            price_per_kg=req.price_per_kg,
            delivery_days=req.delivery_days,
            note=req.note,
        )
        import main
        main.notify_admin_event(
            background_tasks,
            subject=f"[RFQ Quote] Farmer bid Rs.{req.price_per_kg}/kg on RFQ #{rfq_id}",
            title=f"New Farmer Quote on RFQ #{rfq_id}",
            lines=[
                ("Farmer", f"{user.get('name') or user['email']} ({user['email']})"),
                ("Quoted Rate", f"Rs.{req.price_per_kg}/kg • Delivery in {req.delivery_days} days"),
            ],
        )
        return {"bid": bid}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/api/rfqs/{rfq_id}/accept/{bid_id}")
def api_accept_rfq_bid(
    rfq_id: int,
    bid_id: int,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.get_current_user),
):
    try:
        rfq = db_extras.accept_rfq_bid(rfq_id, bid_id, user["email"])
        import main
        main.notify_admin_event(
            background_tasks,
            subject=f"[B2B RFQ Accepted] RFQ #{rfq_id} • Bid #{bid_id}",
            title=f"B2B Quote Bid Accepted (RFQ #{rfq_id})",
            lines=[
                ("Buyer", f"{user.get('name') or user['email']} ({user['email']})"),
                ("RFQ & Bid", f"RFQ #{rfq_id} / Bid #{bid_id}"),
                ("Crop", rfq.get("crop", "")),
            ],
        )
        return {"rfq": rfq}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))


@router.get("/api/gear-rentals")
def api_list_gear():
    return {"gear": db_extras.list_gear()}


@router.post("/api/gear-rentals")
def api_create_gear(
    req: GearCreateRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.require_roles("farmer", "admin")),
):
    safe_img = (req.image_url or "").strip()
    if len(safe_img) > 450_000:
        raise HTTPException(status_code=413, detail="Uploaded photo is too large (max ~350 KB after compression).")
    gear = db_extras.create_gear(
        owner_email=user["email"],
        owner_name=user.get("name") or user["email"],
        title=req.title,
        category=req.category,
        location=req.location,
        rate_per_day=req.rate_per_day,
        specs=req.specs,
        image_url=safe_img,
    )
    import main
    main.notify_admin_event(
        background_tasks,
        subject=f"[New Gear Listed] {req.title} (Rs.{req.rate_per_day}/day)",
        title="New Kisan Gear Share Equipment Listed",
        lines=[
            ("Owner", f"{user.get('name') or user['email']} ({user['email']})"),
            ("Equipment", f"{req.title} ({req.category})"),
            ("Rate & Location", f"Rs.{req.rate_per_day}/day • {req.location}"),
        ],
    )
    return {"gear": gear}


@router.post("/api/gear-rentals/{gear_id}/book")
def api_book_gear(
    gear_id: int,
    req: GearBookRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.get_current_user),
):
    try:
        booking = db_extras.book_gear(
            gear_id=gear_id,
            renter_email=user["email"],
            renter_name=user.get("name") or user["email"],
            start_date=req.start_date,
            days=req.days,
        )
        import main
        gear_title = booking.get("gear_title") or f"Equipment #{gear_id}"
        gear_loc = booking.get("gear_location") or "Farm Hub"
        renter_email = (user.get("email") or "").strip().lower()
        renter_name = user.get("name") or renter_email
        main.notify_admin_event(
            background_tasks,
            subject=f"[Gear Booking] {gear_title} booked for {req.days} day(s)",
            title="Kisan Gear Share Booking Confirmed",
            lines=[
                ("Equipment", f"{gear_title} (#{gear_id})"),
                ("Location", gear_loc),
                ("Renter", f"{renter_name} ({renter_email})"),
                ("Start Date & Days", f"{req.start_date} • {req.days} day(s)"),
                ("Total Cost", f"Rs.{booking.get('total_cost', 0)}"),
            ],
        )
        if "@" in renter_email and main.is_email_configured():
            background_tasks.add_task(
                main._send_html_email,
                renter_email,
                f"[Confirmed] Tractor & Gear Booking #{booking['id']}: {gear_title}",
                (
                    f"Namaste {renter_name},\n\n"
                    f"Your Kisan Gear Share booking #{booking['id']} is confirmed!\n"
                    f"Equipment: {gear_title}\n"
                    f"Location: {gear_loc}\n"
                    f"Start Date: {req.start_date} ({req.days} day(s))\n"
                    f"Total Rent: Rs.{booking.get('total_cost', 0)}\n"
                ),
                (
                    f"<h3>Kisan Gear Share Booking Confirmed (#{booking['id']})</h3>"
                    f"<p>Namaste <b>{html.escape(renter_name)}</b>, your tractor/equipment rental is booked:</p>"
                    f"<ul>"
                    f"<li><b>Equipment:</b> {html.escape(gear_title)}</li>"
                    f"<li><b>Pickup / Hub:</b> {html.escape(gear_loc)}</li>"
                    f"<li><b>Schedule:</b> {html.escape(req.start_date)} &bull; {req.days} day(s)</li>"
                    f"<li><b>Total Payable:</b> Rs.{booking.get('total_cost', 0)}</li>"
                    f"</ul>"
                ),
            )
        return {"booking": booking}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/api/gear-rentals/{gear_id}/toggle")
def api_toggle_gear(
    gear_id: int,
    user: dict = Depends(auth_deps.require_roles("farmer", "admin")),
):
    is_admin = (user.get("role") or "").lower() == "admin"
    try:
        return {"gear": db_extras.toggle_gear_availability(gear_id, user["email"], is_admin=is_admin)}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))


@router.post("/api/gear-bookings/{booking_id}/cancel")
def api_cancel_gear_booking(
    booking_id: int,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.get_current_user),
):
    is_admin = (user.get("role") or "").lower() == "admin"
    try:
        booking = db_extras.cancel_gear_booking(booking_id, user["email"], is_admin=is_admin)
        import main
        main.notify_admin_event(
            background_tasks,
            subject=f"[Gear Booking Cancelled] #{booking_id} ({booking.get('gear_title', '')})",
            title=f"Gear Booking #{booking_id} Cancelled",
            lines=[
                ("Actor", f"{user.get('name') or user['email']} ({user['email']})"),
                ("Equipment", booking.get("gear_title", "")),
                ("Date", str(booking.get("start_date", ""))),
            ],
        )
        return {"booking": booking}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))


@router.get("/api/gear-bookings")
@router.get("/api/gear-rentals/bookings")
def api_my_gear_bookings(user: dict = Depends(auth_deps.get_current_user)):
    return {"bookings": db_extras.list_my_gear_bookings(user["email"])}
