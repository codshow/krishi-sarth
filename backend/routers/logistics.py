import os
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Query, Request

import db_extras
from services import logistics

router = APIRouter(tags=["Logistics"])


@router.get("/api/logistics/quote")
def api_logistics_quote(
    pickup_pin: str = Query(..., min_length=6, max_length=20),
    drop_pin: str = Query(..., min_length=6, max_length=20),
    weight_kg: float = Query(5.0, gt=0),
    distance_km: float = Query(12.0, gt=0),
):
    quote = logistics.check_serviceability(
        pickup_pin=pickup_pin,
        drop_pin=drop_pin,
        weight_kg=weight_kg,
        distance_km=distance_km,
    )
    return {
        "shiprocket_enabled": logistics.is_shiprocket_configured(),
        **quote,
    }


@router.post("/api/webhooks/logistics")
async def api_logistics_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    x_api_key: Optional[str] = Header(default=None),
    x_webhook_secret: Optional[str] = Header(default=None),
):
    configured_secret = (os.getenv("SHIPROCKET_WEBHOOK_SECRET") or "").strip()
    if configured_secret:
        provided = (x_api_key or x_webhook_secret or "").strip()
        if provided != configured_secret:
            raise HTTPException(status_code=401, detail="Invalid webhook secret")

    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON payload")

    order_id_hint = str(payload.get("order_id") or payload.get("sr_order_id") or "").strip()
    shipment_id = str(payload.get("shipment_id") or "").strip()
    awb = str(payload.get("awb") or payload.get("awb_code") or "").strip()
    current_status = str(payload.get("current_status") or payload.get("status") or "").strip()
    courier_name = str(payload.get("courier_name") or "").strip()
    tracking_url = str(payload.get("tracking_url") or (f"https://shiprocket.co/tracking/{awb}" if awb else "")).strip()
    rider_name = str(payload.get("rider_name") or payload.get("driver_name") or "").strip()
    rider_phone = str(payload.get("rider_phone") or payload.get("driver_phone") or "").strip()

    order = db_extras.find_order_for_webhook(order_id=order_id_hint, shipment_id=shipment_id, awb=awb)
    if not order:
        return {"ok": True, "matched": False, "message": "Order not found in Krishi-Sarthi"}

    mapped_stage = logistics.map_shiprocket_webhook_status(current_status)
    db_extras.update_order_logistics(
        order["order_id"],
        courier_order_id=order_id_hint,
        shipment_id=shipment_id,
        tracking_id=awb,
        tracking_url=tracking_url,
        logistics_partner=courier_name,
        driver_name=rider_name,
        driver_phone=rider_phone,
        logistics_provider="shiprocket",
    )

    updated = order
    if mapped_stage and mapped_stage != "cancelled":
        updated = db_extras.update_order_tracking(order["order_id"], mapped_stage)
        if mapped_stage in {"picked_up", "out_for_delivery"}:
            from routers.farmer import _queue_delivery_otp_email
            _queue_delivery_otp_email(updated, background_tasks)

    import main
    main.notify_admin_event(
        background_tasks,
        subject=f"[Shiprocket Webhook] {order['order_id']} -> {current_status or mapped_stage}",
        title=f"Live Courier Update: {order['order_id']}",
        lines=[
            ("Order ID", order["order_id"]),
            ("Courier Status", current_status or "Updated"),
            ("Mapped Stage", mapped_stage or order.get("tracking_stage", "")),
            ("AWB / Tracking", awb or order.get("tracking_id", "")),
            ("Partner", courier_name or order.get("logistics_partner", "")),
        ],
    )
    return {"ok": True, "matched": True, "order_id": order["order_id"], "tracking_stage": updated.get("tracking_stage")}
