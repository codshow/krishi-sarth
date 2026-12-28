import hashlib
import hmac
import os
import random
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException
from pydantic import BaseModel

import auth_deps
import db
import db_extras

router = APIRouter()


class CartUpsertRequest(BaseModel):
    listing_id: int
    quantity_kg: float


class CartCheckoutRequest(BaseModel):
    buyer_name: str
    buyer_phone: str
    delivery_address: str = ""
    delivery_mode: str = "delivery"
    delivery_slot: str = "Dawn Harvest (6 AM - 9 AM)"
    payment_method: str = "UPI"
    payment_detail: str = ""
    use_harit_credits: bool = False
    crate_return: bool = True
    razorpay_order_id: str = ""
    razorpay_payment_id: str = ""
    razorpay_signature: str = ""


class PaymentOrderRequest(BaseModel):
    amount_inr: float
    currency: str = "INR"
    receipt: str = "ks_order"


class PaymentVerifyRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str = ""


class VerifyDeliveryRequest(BaseModel):
    otp: str


class ReviewCreateRequest(BaseModel):
    order_id: str
    listing_id: int
    rating: int
    comment: str = ""


class WishlistToggleRequest(BaseModel):
    listing_id: int
    target_price_kg: float = 0.0


class SubscriptionCreateRequest(BaseModel):
    title: str
    items: list[dict]
    frequency: str = "weekly"
    delivery_slot: str = "Dawn Harvest (6 AM - 9 AM)"
    total_per_cycle: float


class UserProfileUpdateRequest(BaseModel):
    name: str = ""
    phone: str = ""
    farm_location: str = ""
    fpo_name: str = ""
    upi_payout_id: str = ""
    organic_cert_id: str = ""


@router.get("/api/impact-stats")
def api_impact_stats():
    return db_extras.get_platform_impact_stats()


@router.get("/api/flash-deals")
def api_flash_deals():
    listings = db.get_listings()
    perishables = [
        item for item in listings
        if any(w in item["crop"].lower() for w in ("tomato", "spinach", "litchi", "mango", "banana", "carrot", "peas", "okra", "cauliflower"))
        and float(item.get("quantity_kg", 0)) > 0
    ]
    deals = []
    for item in perishables[:6]:
        flash_price = round(float(item["price_per_kg"]) * 0.85, 2)
        deals.append({**item, "original_price_kg": item["price_per_kg"], "flash_price_kg": flash_price, "discount_pct": 15})
    return {"deals": deals}


@router.get("/api/user/profile")
def api_user_profile(user: dict = Depends(auth_deps.get_current_user)):
    return {"profile": db_extras.get_user_profile(user["email"])}


@router.put("/api/user/profile")
def api_update_user_profile(
    req: UserProfileUpdateRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.get_current_user),
):
    profile = db_extras.update_user_account(
        email=user["email"],
        name=req.name or user.get("name", ""),
        phone=req.phone,
        role=user.get("role", "customer"),
        farm_location=req.farm_location,
        fpo_name=req.fpo_name,
        upi_payout_id=req.upi_payout_id,
        organic_cert_id=req.organic_cert_id,
    )
    import main
    main.notify_admin_event(
        background_tasks,
        subject=f"[Profile Updated] {profile.get('name') or user['email']}",
        title="User Account Profile Updated",
        lines=[
            ("User", f"{profile.get('name', '')} ({user['email']})"),
            ("Role", str(user.get("role", "customer")).upper()),
            ("Phone", req.phone or "-"),
            ("Location", req.farm_location or "-"),
            ("UPI / Cert", f"{req.upi_payout_id or '-'} / {req.organic_cert_id or '-'}"),
        ],
    )
    return {"profile": profile}


@router.get("/api/cart")
def api_get_cart(user: dict = Depends(auth_deps.get_current_user)):
    items = db_extras.get_cart(user["email"])
    subtotal = round(sum(float(it["price_per_kg"]) * float(it["cart_qty_kg"]) for it in items), 2)
    return {"items": items, "subtotal": subtotal}


@router.post("/api/cart")
def api_upsert_cart(req: CartUpsertRequest, user: dict = Depends(auth_deps.get_current_user)):
    try:
        items = db_extras.upsert_cart_item(user["email"], req.listing_id, req.quantity_kg)
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    subtotal = round(sum(float(it["price_per_kg"]) * float(it["cart_qty_kg"]) for it in items), 2)
    return {"items": items, "subtotal": subtotal}


@router.delete("/api/cart/{listing_id}")
def api_remove_cart(listing_id: int, user: dict = Depends(auth_deps.get_current_user)):
    items = db_extras.upsert_cart_item(user["email"], listing_id, 0)
    return {"items": items}


def _verify_rzp_sig(order_id: str, payment_id: str, sig: str) -> bool:
    secret = os.getenv("RAZORPAY_KEY_SECRET", "").strip()
    if not secret:
        return True
    expected = hmac.new(secret.encode(), f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, sig or "")


@router.post("/api/payments/create-order")
def api_create_payment_order(req: PaymentOrderRequest, user: dict = Depends(auth_deps.get_current_user)):
    key_id = os.getenv("RAZORPAY_KEY_ID", "").strip()
    key_sec = os.getenv("RAZORPAY_KEY_SECRET", "").strip()
    paise = max(100, int(round(float(req.amount_inr) * 100)))
    if key_id and key_sec:
        import requests
        r = requests.post(
            "https://api.razorpay.com/v1/orders",
            auth=(key_id, key_sec),
            json={"amount": paise, "currency": req.currency, "receipt": req.receipt[:40]},
            timeout=10,
        )
        if r.status_code in (200, 201):
            data = r.json()
            return {"mode": "razorpay-live", "key_id": key_id, "order_id": data["id"], "amount": paise, "currency": req.currency}
    return {
        "mode": "sandbox-verified",
        "key_id": "rzp_test_krishisarthi",
        "order_id": f"order_ks_{random.randint(1000000, 9999999)}",
        "amount": paise,
        "currency": req.currency,
    }


@router.post("/api/payments/verify")
def api_verify_payment(req: PaymentVerifyRequest, user: dict = Depends(auth_deps.get_current_user)):
    if not _verify_rzp_sig(req.razorpay_order_id, req.razorpay_payment_id, req.razorpay_signature):
        raise HTTPException(status_code=400, detail="Invalid payment signature")
    return {"verified": True, "razorpay_order_id": req.razorpay_order_id, "razorpay_payment_id": req.razorpay_payment_id}


@router.post("/api/cart/checkout")
def api_cart_checkout(
    req: CartCheckoutRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.get_current_user),
    idempotency_key: Optional[str] = Header(default=None),
):
    from services.infra import cache, idempotency_store

    if idempotency_key:
        cached = idempotency_store.get(f"cart_checkout:{user.get('email', '')}", idempotency_key)
        if cached is not None:
            return cached
    if req.razorpay_order_id and req.razorpay_payment_id:
        if not _verify_rzp_sig(req.razorpay_order_id, req.razorpay_payment_id, req.razorpay_signature):
            raise HTTPException(status_code=400, detail="Payment verification signature mismatch")
    import main
    smtp_ready = main.is_email_configured()
    try:
        order = db_extras.checkout_cart_atomic(
            email=user["email"],
            buyer_name=req.buyer_name.strip() or user.get("name", "Customer"),
            buyer_phone=req.buyer_phone.strip(),
            delivery_address=req.delivery_address.strip(),
            delivery_mode=req.delivery_mode,
            delivery_slot=req.delivery_slot,
            payment_method=req.payment_method,
            payment_detail=req.payment_detail,
            use_harit_credits=req.use_harit_credits,
            crate_return=req.crate_return,
            smtp_ready=smtp_ready,
            razorpay_order_id=req.razorpay_order_id,
            razorpay_payment_id=req.razorpay_payment_id,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    import main
    if order["email_sent"]:
        background_tasks.add_task(
            main._send_html_email,
            order["buyer_email"],
            f"Order Confirmed ({order['order_id']}) - {order['crop']}",
            f"Order {order['order_id']} confirmed. Total Rs.{order['grand_total']:.2f}. Delivery OTP: {order['delivery_otp']}",
            main.build_order_receipt_html(order),
            order,
        )
    main.notify_farmers_new_order(background_tasks, order)
    main.notify_admin_event(
        background_tasks,
        subject=f"[New Cart Order] {order['order_id']} • Rs.{order['grand_total']:.2f}",
        title=f"Bundle Order Placed: {order['order_id']}",
        lines=[
            ("Customer", f"{order['buyer_name']} ({order.get('buyer_phone', '')} / {order.get('buyer_email', '')})"),
            ("Items", order.get("crop", "Basket Bundle")),
            ("Total & Method", f"Rs.{order['grand_total']:.2f} via {order['payment_method']}"),
            ("Delivery Address", order.get("delivery_address", "")),
        ],
        order=order,
        skip_email=order.get("buyer_email", "") if order.get("email_sent") else "",
    )
    cache.delete_prefix("listings:")
    res_body = {"order": order}
    if idempotency_key:
        idempotency_store.set(f"cart_checkout:{user.get('email', '')}", idempotency_key, res_body)
    return res_body


@router.post("/api/orders/{order_id}/cancel")
def api_cancel_order(order_id: str, background_tasks: BackgroundTasks, user: dict = Depends(auth_deps.get_current_user)):
    is_admin = (user.get("role") or "").lower() == "admin"
    try:
        updated = db_extras.cancel_order_atomic(order_id, user["email"], is_admin=is_admin)
        import main
        main.notify_admin_event(
            background_tasks,
            subject=f"[Order Cancelled] {order_id}",
            title=f"Order {order_id} Cancelled",
            lines=[
                ("Order ID", order_id),
                ("Cancelled By", user.get("email", "")),
                ("Refund / Stock", "Inventory restored"),
            ],
        )
        return {"order": updated}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/api/orders/{order_id}/verify-delivery")
def api_verify_delivery_otp(
    order_id: str,
    req: VerifyDeliveryRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.require_roles("farmer", "admin")),
):
    try:
        updated = db_extras.verify_delivery_otp(order_id, req.otp)
        import main
        main.notify_admin_event(
            background_tasks,
            subject=f"[Delivery Verified & Escrow Released] {order_id}",
            title=f"Order {order_id} Delivered & Settled",
            lines=[
                ("Order ID", order_id),
                ("Produce", updated.get("crop", "")),
                ("Escrow Status", updated.get("escrow_status", "released")),
                ("Verified By", user.get("email", "")),
            ],
        )
        return {"order": updated}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/api/trace/{order_id}")
def api_trace_order(order_id: str):
    trace = db_extras.get_order_trace(order_id)
    if not trace:
        raise HTTPException(status_code=404, detail="Order provenance record not found")
    return {"trace": trace}


@router.get("/api/reviews")
def api_get_reviews(listing_id: Optional[int] = None):
    return {"reviews": db_extras.get_reviews(listing_id=listing_id)}


@router.post("/api/reviews")
def api_add_review(
    req: ReviewCreateRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.get_current_user),
):
    rev = db_extras.add_review(
        order_id=req.order_id,
        listing_id=req.listing_id,
        user_email=user["email"],
        user_name=user.get("name") or user["email"].split("@")[0],
        rating=req.rating,
        comment=req.comment,
    )
    import main
    main.notify_admin_event(
        background_tasks,
        subject=f"[New Review] {req.rating}★ on Listing #{req.listing_id}",
        title="New Product Review Submitted",
        lines=[
            ("Reviewer", f"{user.get('name') or user['email']} ({user['email']})"),
            ("Order & Listing", f"{req.order_id} / #{req.listing_id}"),
            ("Rating", f"{req.rating} / 5"),
            ("Comment", req.comment or "-"),
        ],
    )
    return {"review": rev}


@router.get("/api/wishlist")
def api_get_wishlist(user: dict = Depends(auth_deps.get_current_user)):
    return {"items": db_extras.get_wishlist(user["email"])}


@router.post("/api/wishlist/toggle")
def api_toggle_wishlist(req: WishlistToggleRequest, user: dict = Depends(auth_deps.get_current_user)):
    return db_extras.toggle_wishlist(user["email"], req.listing_id, req.target_price_kg)


@router.get("/api/subscriptions")
def api_get_subscriptions(user: dict = Depends(auth_deps.get_current_user)):
    return {"subscriptions": db_extras.get_subscriptions(user["email"])}


@router.post("/api/subscriptions")
def api_create_subscription(
    req: SubscriptionCreateRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.get_current_user),
):
    sub = db_extras.create_subscription(
        email=user["email"],
        title=req.title,
        items=req.items,
        frequency=req.frequency,
        delivery_slot=req.delivery_slot,
        total_per_cycle=req.total_per_cycle,
    )
    import main
    main.notify_admin_event(
        background_tasks,
        subject=f"[New Weekly Box] {sub['title']} ({user['email']})",
        title="New Harvest Subscription Created",
        lines=[
            ("Subscriber", user["email"]),
            ("Box Title", sub["title"]),
            ("Cycle Total", f"Rs.{sub['total_per_cycle']}"),
            ("Schedule", f"{sub['frequency']} • {sub['delivery_slot']}"),
        ],
    )
    return {"subscription": sub}


@router.post("/api/subscriptions/{sub_id}/toggle")
def api_toggle_subscription(sub_id: int, user: dict = Depends(auth_deps.get_current_user)):
    try:
        return {"subscription": db_extras.toggle_subscription(sub_id, user["email"])}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
