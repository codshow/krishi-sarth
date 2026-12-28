import hashlib
import math
import os
import re
import threading
import time
from typing import Any, Optional

import requests

MAX_DELIVERY_RADIUS_KM = 50.0

_HUB_COORDS: dict[str, tuple[float, float]] = {
    "madhepura": (25.92, 86.79),
    "singheshwar": (25.98, 86.80),
    "kumarkhand": (26.01, 86.91),
    "darbhanga": (26.15, 85.89),
    "mithila": (26.15, 85.89),
    "madhubani": (26.35, 86.07),
    "patna": (25.59, 85.13),
    "saharsa": (25.88, 86.60),
    "purnia": (25.77, 87.47),
    "katihar": (25.54, 87.57),
    "bhagalpur": (25.24, 86.98),
    "muzaffarpur": (26.12, 85.39),
    "khagaria": (25.50, 86.47),
    "chhapra": (25.78, 84.73),
    "nalanda": (25.13, 85.44),
    "vaishali": (25.68, 85.21),
    "goraul": (25.75, 85.27),
    "samastipur": (25.86, 85.78),
    "begusarai": (25.41, 86.13),
    "gaya": (24.79, 85.00),
    "supaul": (26.12, 86.60),
    "banka": (24.88, 86.92),
    "bhojpur": (25.55, 84.66),
    "kolkata": (22.57, 88.36),
    "haldia": (22.06, 88.07),
    "nadia": (23.47, 88.55),
    "ranaghat": (23.17, 88.56),
    "siliguri": (26.72, 88.39),
    "kalimpong": (27.06, 88.47),
    "burdwan": (23.23, 87.86),
    "delhi": (28.61, 77.20),
    "new delhi": (28.61, 77.20),
    "noida": (28.53, 77.39),
    "gurgaon": (28.45, 77.02),
    "gurugram": (28.45, 77.02),
    "mumbai": (19.07, 72.87),
    "pune": (18.52, 73.85),
    "bengaluru": (12.97, 77.59),
    "bangalore": (12.97, 77.59),
    "hyderabad": (17.38, 78.48),
    "chennai": (13.08, 80.27),
    "lucknow": (26.84, 80.94),
    "varanasi": (25.31, 82.97),
    "ranchi": (23.34, 85.30),
}


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _resolve_hub(text: str) -> Optional[tuple[float, float]]:
    low = (text or "").lower()
    for name, coords in _HUB_COORDS.items():
        if name in low:
            return coords
    return None


def validate_delivery_radius(
    farm_location: str,
    delivery_address: str,
    fallback_km: float = 10.0,
) -> dict[str, Any]:
    """Enforce the 50 km hyperlocal delivery lock between farm and customer."""
    farm_pin = extract_pincode(farm_location)
    drop_pin = extract_pincode(delivery_address)

    c1 = _resolve_hub(farm_location)
    c2 = _resolve_hub(delivery_address)
    if c1 and c2:
        dist = round(_haversine_km(c1[0], c1[1], c2[0], c2[1]), 1)
        eff = round(min(float(fallback_km or 8.0), MAX_DELIVERY_RADIUS_KM - 1), 1) if dist == 0 else dist
        if eff > MAX_DELIVERY_RADIUS_KM:
            return {
                "allowed": False,
                "distance_km": eff,
                "reason": f"Delivery is locked to {int(MAX_DELIVERY_RADIUS_KM)} km around the farm ({eff:.0f} km away). Choose Self-Pickup or order from a nearby farm.",
            }
        return {"allowed": True, "distance_km": eff, "reason": "Within 50 km"}

    if farm_pin and drop_pin and farm_pin[:2] != drop_pin[:2]:
        return {
            "allowed": False,
            "distance_km": 250.0,
            "reason": f"Delivery is locked to {int(MAX_DELIVERY_RADIUS_KM)} km around the farm (PIN {drop_pin} is outside {farm_pin} region). Choose Self-Pickup or a nearby farm.",
        }

    eff_fallback = float(fallback_km or 10.0)
    if eff_fallback > MAX_DELIVERY_RADIUS_KM:
        return {
            "allowed": False,
            "distance_km": eff_fallback,
            "reason": f"Delivery is locked to {int(MAX_DELIVERY_RADIUS_KM)} km around the farm ({eff_fallback:.0f} km away). Choose Self-Pickup or a nearby farm.",
        }
    return {"allowed": True, "distance_km": eff_fallback, "reason": "Within 50 km"}

_TOKEN_LOCK = threading.Lock()
_TOKEN_CACHE: dict[str, Any] = {"token": "", "expires_at": 0.0}
_PICKUP_CACHE: set[str] = set()

_PIN_RE = re.compile(r"\b([1-9]\d{5})\b")

_SHIPROCKET_STAGE_MAP = {
    "AWB ASSIGNED": "packed",
    "PICKUP SCHEDULED": "packed",
    "PICKUP GENERATED": "packed",
    "PICKED UP": "picked_up",
    "IN TRANSIT": "picked_up",
    "SHIPPED": "picked_up",
    "REACHED AT DESTINATION HUB": "picked_up",
    "OUT FOR DELIVERY": "out_for_delivery",
    "DELIVERED": "delivered",
    "CANCELED": "cancelled",
    "CANCELLED": "cancelled",
}


def get_base_url() -> str:
    return (os.getenv("SHIPROCKET_BASE_URL") or "https://apiv2.shiprocket.in/v1/external").rstrip("/")


def is_shiprocket_configured() -> bool:
    provider = (os.getenv("LOGISTICS_PROVIDER") or "auto").strip().lower()
    if provider == "mock":
        return False
    email = (os.getenv("SHIPROCKET_API_EMAIL") or "").strip()
    password = (os.getenv("SHIPROCKET_API_PASSWORD") or "").strip()
    return bool(email and password)


def extract_pincode(text: str, default: str = "") -> str:
    match = _PIN_RE.search(text or "")
    return match.group(1) if match else default


def _fallback_quote(weight_kg: float, distance_km: float, reason: str = "local_fallback") -> dict[str, Any]:
    w = max(0.5, float(weight_kg or 1.0))
    d = max(1.0, float(distance_km or 10.0))
    partner = "Porter Mini-Tempo" if w > 50 else "Rapido Parcel / Hyperlocal EV"
    fee = round(45.0 + (d * 4.5), 2)
    return {
        "serviceable": True,
        "mode": "local_fallback",
        "provider": reason,
        "partner": partner,
        "fee": fee,
        "etd": "Same Day / Farm Direct",
        "courier_company_id": None,
    }


def get_shiprocket_token(force_refresh: bool = False) -> Optional[str]:
    if not is_shiprocket_configured():
        return None
    now = time.time()
    with _TOKEN_LOCK:
        if not force_refresh and _TOKEN_CACHE["token"] and now < _TOKEN_CACHE["expires_at"]:
            return _TOKEN_CACHE["token"]
        email = (os.getenv("SHIPROCKET_API_EMAIL") or "").strip()
        password = (os.getenv("SHIPROCKET_API_PASSWORD") or "").strip()
        try:
            resp = requests.post(
                f"{get_base_url()}/auth/login",
                json={"email": email, "password": password},
                timeout=10,
            )
            if resp.status_code != 200:
                return None
            data = resp.json() or {}
            token = (data.get("token") or "").strip()
            if not token:
                return None
            _TOKEN_CACHE["token"] = token
            # Shiprocket JWT tokens are valid for 10 days; refresh after 9 days
            _TOKEN_CACHE["expires_at"] = now + (9 * 24 * 3600)
            return token
        except Exception:
            return None


def _shiprocket_request(method: str, path: str, **kwargs) -> Optional[requests.Response]:
    from services.infra import CircuitOpenError, shiprocket_breaker

    if not shiprocket_breaker.allow_request():
        return None
    token = get_shiprocket_token()
    if not token:
        return None
    headers = dict(kwargs.pop("headers", {}) or {})
    headers["Authorization"] = f"Bearer {token}"
    headers.setdefault("Content-Type", "application/json")
    url = f"{get_base_url()}{path}"
    try:
        resp = requests.request(method, url, headers=headers, timeout=12, **kwargs)
        if resp.status_code == 401:
            token = get_shiprocket_token(force_refresh=True)
            if not token:
                shiprocket_breaker.record_failure()
                return None
            headers["Authorization"] = f"Bearer {token}"
            resp = requests.request(method, url, headers=headers, timeout=12, **kwargs)
        if resp.status_code >= 500:
            shiprocket_breaker.record_failure()
        else:
            shiprocket_breaker.record_success()
        return resp
    except CircuitOpenError:
        return None
    except Exception:
        shiprocket_breaker.record_failure()
        return None


def check_serviceability(
    pickup_pin: str,
    drop_pin: str,
    weight_kg: float = 5.0,
    distance_km: float = 12.0,
) -> dict[str, Any]:
    p_pin = extract_pincode(pickup_pin)
    d_pin = extract_pincode(drop_pin)
    if not is_shiprocket_configured() or not p_pin or not d_pin:
        return _fallback_quote(weight_kg, distance_km, reason="local_fallback")

    resp = _shiprocket_request(
        "GET",
        "/courier/serviceability/",
        params={
            "pickup_postcode": p_pin,
            "delivery_postcode": d_pin,
            "weight": max(0.5, round(float(weight_kg or 1.0), 2)),
            "cod": 0,
        },
    )
    if not resp or resp.status_code != 200:
        return _fallback_quote(weight_kg, distance_km, reason="shiprocket_unavailable_fallback")

    try:
        payload = resp.json() or {}
        couriers = (payload.get("data") or {}).get("available_courier_companies") or []
    except Exception:
        couriers = []

    if not couriers:
        return _fallback_quote(weight_kg, distance_km, reason="rural_pin_fallback")

    # Prefer hyperlocal / fastest / cheapest courier
    best = min(
        couriers,
        key=lambda c: (
            0 if "hyperlocal" in str(c.get("courier_name", "")).lower() or "porter" in str(c.get("courier_name", "")).lower() else 1,
            float(c.get("rate") or 999999),
        ),
    )
    return {
        "serviceable": True,
        "mode": "shiprocket",
        "provider": "shiprocket",
        "partner": best.get("courier_name") or "Shiprocket Hyperlocal",
        "fee": round(float(best.get("rate") or 55.0), 2),
        "etd": best.get("etd") or "1-2 Days",
        "courier_company_id": best.get("courier_company_id"),
    }


def ensure_farmer_pickup_location(farmer_info: Optional[dict[str, Any]]) -> str:
    """Register or reuse a farmer-specific pickup address in Shiprocket."""
    default_pickup = (os.getenv("SHIPROCKET_PICKUP_LOCATION") or "Primary").strip() or "Primary"
    if not farmer_info or not is_shiprocket_configured():
        return default_pickup

    addr = (farmer_info.get("address") or "").strip()
    pin = extract_pincode(addr)
    if not addr or not pin:
        return default_pickup

    key_src = f"{farmer_info.get('email', '')}|{farmer_info.get('name', '')}|{pin}|{addr}".lower()
    nickname = "KSFARM_" + hashlib.sha1(key_src.encode("utf-8")).hexdigest()[:8].upper()
    if nickname in _PICKUP_CACHE:
        return nickname

    phone = re.sub(r"\D", "", str(farmer_info.get("phone") or ""))[-10:] or "9999999999"
    parts = [p.strip() for p in addr.split(",") if p.strip()]
    city = parts[-2] if len(parts) >= 2 else (parts[0] if parts else "Patna")
    city = re.sub(r"\b[1-9]\d{5}\b", "", city).strip() or "Patna"

    payload = {
        "pickup_location": nickname,
        "name": (farmer_info.get("name") or "Krishi Farmer").strip()[:50],
        "email": (farmer_info.get("email") or "farmers@krishisarthi.in").strip(),
        "phone": phone,
        "address": addr[:80],
        "address_2": "",
        "city": city[:30],
        "state": "Bihar",
        "country": "India",
        "pin_code": pin,
    }
    resp = _shiprocket_request("POST", "/settings/company/addpickup", json=payload)
    if resp is not None and resp.status_code in (200, 201, 422):
        # 422 often indicates pickup_location already exists; cache and use it
        _PICKUP_CACHE.add(nickname)
        return nickname
    return default_pickup


def dispatch_shiprocket_order(order: dict[str, Any], farmer_info: Optional[dict[str, Any]] = None) -> dict[str, Any]:
    """Create a Shiprocket adhoc order + assign AWB when farmer packs a delivery order."""
    if not is_shiprocket_configured():
        return {"dispatched": False, "mode": "local_fallback", "reason": "Shiprocket credentials not configured"}

    if (order.get("delivery_mode") or "delivery") != "delivery":
        return {"dispatched": False, "mode": "pickup", "reason": "Self-pickup order does not require courier"}

    drop_addr = (order.get("delivery_address") or order.get("buyer_address") or "").strip()
    drop_pin = extract_pincode(drop_addr, default="800001")
    pickup_location = ensure_farmer_pickup_location(farmer_info)
    qty_kg = max(1.0, float(order.get("quantity_kg") or 1.0))
    subtotal = round(float(order.get("crop_subtotal") or order.get("grand_total") or 100.0), 2)

    buyer_phone = re.sub(r"\D", "", str(order.get("buyer_phone") or ""))[-10:] or "9999999999"
    order_payload = {
        "order_id": str(order.get("order_id")),
        "order_date": str(order.get("ordered_at") or "")[:19].replace("T", " ") or "2026-12-18 12:00",
        "pickup_location": pickup_location,
        "billing_customer_name": (order.get("buyer_name") or "Krishi Customer").strip(),
        "billing_last_name": "",
        "billing_address": drop_addr or "Customer Address",
        "billing_city": "Patna",
        "billing_pincode": drop_pin,
        "billing_state": "Bihar",
        "billing_country": "India",
        "billing_email": (order.get("buyer_email") or "orders@krishisarthi.in").strip(),
        "billing_phone": buyer_phone,
        "shipping_is_billing": True,
        "order_items": [
            {
                "name": str(order.get("crop") or "Fresh Organic Produce"),
                "sku": f"KS-{order.get('listing_id', 1)}",
                "units": 1,
                "selling_price": subtotal,
            }
        ],
        "payment_method": "COD" if str(order.get("payment_method", "")).upper() == "COD" else "Prepaid",
        "sub_total": subtotal,
        "length": 30,
        "breadth": 25,
        "height": 20,
        "weight": round(qty_kg, 2),
    }

    resp = _shiprocket_request("POST", "/orders/create/adhoc", json=order_payload)
    if not resp or resp.status_code not in (200, 201):
        detail = resp.text[:240] if resp is not None else "Network timeout"
        return {"dispatched": False, "mode": "local_fallback", "reason": f"Shiprocket create failed: {detail}"}

    data = resp.json() or {}
    sr_order_id = str(data.get("order_id") or "")
    shipment_id = str(data.get("shipment_id") or "")
    awb_code = str(data.get("awb_code") or "")
    courier_name = str(data.get("courier_name") or "")

    # Attempt AWB assignment if shipment_id exists and AWB isn't assigned yet
    if shipment_id and not awb_code:
        awb_resp = _shiprocket_request("POST", "/courier/assign/awb", json={"shipment_id": int(shipment_id)})
        if awb_resp and awb_resp.status_code == 200:
            awb_data = ((awb_resp.json() or {}).get("response") or {}).get("data") or {}
            awb_code = str(awb_data.get("awb_code") or awb_code)
            courier_name = str(awb_data.get("courier_name") or courier_name)

    tracking_id = awb_code or str(order.get("tracking_id") or "")
    tracking_url = f"https://shiprocket.co/tracking/{awb_code}" if awb_code else ""
    return {
        "dispatched": bool(sr_order_id or shipment_id),
        "mode": "shiprocket",
        "courier_order_id": sr_order_id,
        "shipment_id": shipment_id,
        "tracking_id": tracking_id,
        "tracking_url": tracking_url,
        "logistics_partner": courier_name or order.get("logistics_partner") or "Shiprocket Hyperlocal",
        "reason": "Dispatched via Shiprocket",
    }


def map_shiprocket_webhook_status(status_str: str) -> Optional[str]:
    norm = (status_str or "").strip().upper()
    if norm in _SHIPROCKET_STAGE_MAP:
        return _SHIPROCKET_STAGE_MAP[norm]
    if "OUT FOR DELIVERY" in norm:
        return "out_for_delivery"
    if "PICKED UP" in norm or "IN TRANSIT" in norm:
        return "picked_up"
    if "DELIVERED" in norm:
        return "delivered"
    if "CANCEL" in norm:
        return "cancelled"
    return None
