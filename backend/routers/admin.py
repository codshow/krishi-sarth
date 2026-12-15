import html
import os

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel

import auth_deps
import db
import db_extras

router = APIRouter()


class VerifyUserRequest(BaseModel):
    kyc_status: str


class TicketUpdateRequest(BaseModel):
    status: str
    admin_note: str = ""


class AdminBulkStockRequest(BaseModel):
    location_keywords: list[str] = []
    exclude_farmer: str = ""
    exclude_crop: str = ""
    action: str = "out_of_stock"  # out_of_stock | restock | delete
    restock_kg: float = 100.0


def _build_ticket_update_html(ticket: dict) -> str:
    tid = html.escape(ticket.get("ticket_id", ""))
    name = html.escape(ticket.get("name", "Customer"))
    status = html.escape(ticket.get("status", "Updated"))
    subject = html.escape(ticket.get("subject") or ticket.get("category") or "Support Inquiry")
    note = html.escape(ticket.get("admin_note") or "Our support team is actively reviewing your request.")
    badge_bg = "#16a34a" if status == "Resolved" else "#d97706" if status == "In Progress" else "#4b5563"
    return f"""<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#18181b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f4f4f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;margin:0 auto;background-color:#202024;border-radius:12px;padding:32px;">
    <tr><td style="font-size:18px;font-weight:700;color:#4ade80;padding-bottom:16px;">Krishi-Sarthi Support Desk</td></tr>
    <tr><td style="font-size:22px;font-weight:700;color:#ffffff;padding-bottom:10px;">Ticket {tid} Updated</td></tr>
    <tr><td style="padding-bottom:18px;">
      <span style="display:inline-block;background-color:{badge_bg};color:#ffffff;padding:5px 12px;border-radius:999px;font-size:12px;font-weight:700;">Status: {status}</span>
    </td></tr>
    <tr><td style="font-size:14px;color:#d4d4d8;padding-bottom:16px;">Namaste <strong style="color:#ffffff;">{name}</strong>, there is an update on your ticket regarding <strong>{subject}</strong>:</td></tr>
    <tr><td style="background-color:#27272a;border-left:4px solid #4ade80;border-radius:8px;padding:16px;font-size:14px;line-height:1.6;color:#f4f4f5;">
      <div style="font-size:11px;text-transform:uppercase;color:#a1a1aa;font-weight:700;margin-bottom:6px;">Support Team Response</div>
      {note}
    </td></tr>
    <tr><td style="border-top:1px dashed #3f3f46;margin-top:22px;padding-top:18px;font-size:12px;color:#a1a1aa;">
      Need further help? Call +91 6203295300 or reply to krishisarthii@gmail.com<br/>&copy; 2026 Krishi-Sarthi
    </td></tr>
  </table>
</body>
</html>"""


@router.get("/api/admin/overview")
def api_admin_overview(user: dict = Depends(auth_deps.require_roles("admin"))):
    return {
        "impact": db_extras.get_platform_impact_stats(),
        "users": db_extras.list_users_admin(),
        "tickets": db.get_support_tickets(),
        "orders": db.get_orders()[:30],
    }


@router.get("/api/admin/users")
def api_admin_users(user: dict = Depends(auth_deps.require_roles("admin"))):
    return {"users": db_extras.list_users_admin()}


@router.patch("/api/admin/users/{email}/verify")
def api_admin_verify_user(
    email: str,
    req: VerifyUserRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.require_roles("admin")),
):
    try:
        updated_user = db_extras.verify_user_admin(email, req.kyc_status)
        import main
        main.notify_admin_event(
            background_tasks,
            subject=f"[Admin KYC] {email} -> {req.kyc_status.upper()}",
            title="KYC Verification Updated",
            lines=[
                ("Target User", f"{updated_user.get('name', '')} ({email})"),
                ("New KYC Status", req.kyc_status),
                ("Action By", user.get("email", "admin")),
            ],
        )
        return {"user": updated_user}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/api/admin/tickets/{ticket_id}")
def api_admin_update_ticket(
    ticket_id: str,
    req: TicketUpdateRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.require_roles("admin")),
):
    try:
        updated = db_extras.update_ticket_admin(ticket_id, req.status, req.admin_note)
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    recipient = (updated.get("contact") or "").strip().lower()
    import main
    smtp_ready = main.is_email_configured()
    has_email = "@" in recipient and "." in recipient.split("@")[-1]
    email_notified = bool(has_email and smtp_ready)

    if has_email:
        import main
        note_text = updated.get("admin_note") or "Our support team is actively reviewing your request."
        subject = f"[{updated['ticket_id']}] Ticket Status: {updated['status']}"
        plain = (
            f"Namaste {updated.get('name', 'Customer')},\n\n"
            f"Your Krishi-Sarthi Support Ticket ({updated['ticket_id']}) has been updated.\n"
            f"Status: {updated['status']}\n"
            f"Resolution Note: {note_text}\n\n"
            f"Support Helpline: +91 6203295300 | krishisarthii@gmail.com"
        )
        background_tasks.add_task(
            main._send_html_email,
            recipient,
            subject,
            plain,
            _build_ticket_update_html(updated),
        )

    import main
    main.notify_admin_event(
        background_tasks,
        subject=f"[Admin Ticket Update] {updated['ticket_id']} -> {updated['status']}",
        title=f"Support Ticket {updated['ticket_id']} Updated",
        lines=[
            ("Customer", f"{updated.get('name', 'Customer')} ({updated.get('contact', '')})"),
            ("Status", updated["status"]),
            ("Admin Note", updated.get("admin_note") or "Status updated"),
            ("Updated By", user.get("email", "admin")),
        ],
    )

    return {
        "ticket": updated,
        "email_notified": email_notified,
        "recipient": recipient if has_email else "",
    }


@router.get("/api/admin/listings")
def api_admin_listings(
    q: str = "",
    status: str = "all",
    limit: int = 120,
    user: dict = Depends(auth_deps.require_roles("admin")),
):
    rows = db.get_listings(include_paused=True)
    query = (q or "").strip().lower()
    st = (status or "all").strip().lower()
    filtered = []
    for r in rows:
        if st == "in_stock" and (float(r.get("quantity_kg") or 0) <= 0 or r.get("paused")):
            continue
        if st == "out_of_stock" and float(r.get("quantity_kg") or 0) > 0:
            continue
        if st == "paused" and not r.get("paused"):
            continue
        if query:
            hay = f"{r.get('crop', '')} {r.get('farmer', '')} {r.get('location', '')} {r.get('owner_email', '')}".lower()
            if query not in hay:
                continue
        filtered.append(r)
    return {
        "listings": filtered[: max(1, min(500, int(limit)))],
        "total_matched": len(filtered),
        "total_catalog": len(rows),
    }


@router.post("/api/admin/listings/bulk-stock")
def api_admin_bulk_stock(
    req: AdminBulkStockRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.require_roles("admin")),
):
    action = (req.action or "out_of_stock").strip().lower()
    if action not in {"out_of_stock", "restock", "delete"}:
        raise HTTPException(status_code=400, detail="Invalid action. Use out_of_stock, restock, or delete.")

    loc_kws = [k.strip().lower() for k in (req.location_keywords or []) if k.strip()]
    ex_farmer = (req.exclude_farmer or "").strip().lower()
    ex_crop = (req.exclude_crop or "").strip().lower()

    all_rows = db.get_listings(include_paused=True)
    target_ids = []
    for r in all_rows:
        loc_val = (r.get("location") or "").lower()
        if loc_kws and not any(kw in loc_val for kw in loc_kws):
            continue
        farmer_val = (r.get("farmer") or "").lower()
        crop_val = (r.get("crop") or "").lower()
        if ex_farmer and ex_farmer in farmer_val and (not ex_crop or ex_crop in crop_val):
            continue
        if ex_crop and not ex_farmer and ex_crop in crop_val:
            continue
        target_ids.append(r["id"])

    if target_ids:
        with db._LOCK:
            conn = db._get_conn()
            with conn:
                placeholders = ",".join("?" * len(target_ids))
                if action == "out_of_stock":
                    conn.execute(f"UPDATE listings SET quantity_kg = 0 WHERE id IN ({placeholders})", tuple(target_ids))
                elif action == "restock":
                    qty = max(1.0, float(req.restock_kg or 100.0))
                    conn.execute(
                        f"UPDATE listings SET quantity_kg = ?, paused = 0 WHERE id IN ({placeholders})",
                        (qty, *target_ids),
                    )
                elif action == "delete":
                    conn.execute(f"DELETE FROM listings WHERE id IN ({placeholders})", tuple(target_ids))

    import main
    main.notify_admin_event(
        background_tasks,
        subject=f"[Admin Bulk Catalog] {action} on {len(target_ids)} listing(s)",
        title="Admin Bulk Catalog Update",
        lines=[
            ("Action", action),
            ("Affected Listings", str(len(target_ids))),
            ("Location Filter", ", ".join(loc_kws) if loc_kws else "All India"),
            ("Kept In Stock", f"{req.exclude_crop or 'Any'} by {req.exclude_farmer or 'None'}"),
            ("Admin", user.get("email", "admin")),
        ],
    )
    return {"affected": len(target_ids), "action": action}
