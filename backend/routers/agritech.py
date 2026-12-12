import json

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

import auth_deps
import db_extras
from agents import LANG_CODE_MAP, krishi_graph
from vision_weather import diagnose_crop_image, fetch_village_weather, get_mandi_price_trends

router = APIRouter()


class VaniStreamRequest(BaseModel):
    query: str
    language: str = "en"
    history: list[dict] = []
    weather_context: str = ""


class IotTelemetryRequest(BaseModel):
    plot_name: str = "Plot A - Organic Field"
    soil_moisture_pct: float
    soil_ph: float = 6.8
    temp_c: float = 26.0
    humidity_pct: float = 60.0
    drip_valve_on: bool = False


class ChaupalPostRequest(BaseModel):
    title: str
    content: str
    language: str = "hi"
    audio_hint: str = ""


class ChaupalReplyRequest(BaseModel):
    content: str
    language: str = "hi"


@router.get("/api/weather")
def api_weather(location: str = "Singheshwar, Madhepura"):
    return fetch_village_weather(location)


@router.get("/api/mandi-trends")
def api_mandi_trends(crop: str = "wheat"):
    return get_mandi_price_trends(crop)


@router.post("/api/vision-diagnose", dependencies=[Depends(auth_deps.rate_limit("vision", 15, 60))])
async def api_vision_diagnose(
    file: UploadFile = File(...),
    mode: str = Form("disease"),
    language: str = Form("en"),
    notes: str = Form(""),
):
    img_bytes = await file.read()
    if not img_bytes:
        raise HTTPException(status_code=400, detail="Please upload a valid leaf or Soil Health Card image.")
    if len(img_bytes) > 8 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image size must be under 8 MB.")
    try:
        return diagnose_crop_image(
            image_bytes=img_bytes,
            mime_type=file.content_type or "image/jpeg",
            mode=mode,
            language_code=language,
            notes=notes,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AI Vision error: {exc}")


@router.post("/api/vani-advisor/stream", dependencies=[Depends(auth_deps.rate_limit("vani_stream", 25, 60))])
def api_vani_stream(req: VaniStreamRequest):
    code = (req.language or "en").strip().lower()
    mapped_lang = LANG_CODE_MAP.get(code, "English")
    history_text = " | ".join(
        f"{m.get('role', 'user')}: {m.get('text', '')[:160]}" for m in (req.history or [])[-4:]
    )
    context_str = f"Recent conversation: {history_text}. Weather: {req.weather_context}"
    try:
        res = krishi_graph.invoke(
            {
                "query": req.query,
                "language": mapped_lang,
                "selected_agent": "auto",
                "context_data": context_str,
                "response": "",
            }
        )
        full_text = (res.get("response") or "").strip()
        agent = res.get("selected_agent", "vani")
    except Exception:
        full_text = (
            f"Advisory for '{req.query}': Follow morning drip irrigation (6-9 AM), apply 200L/acre Jeevamrit + Neem Khali, "
            "and list verified harvests on Siddha-Vyapar for 25% higher farm-gate realization."
        )
        agent = "fallback"

    def _event_gen():
        words = full_text.split(" ")
        for idx, word in enumerate(words):
            piece = word + (" " if idx < len(words) - 1 else "")
            yield f"data: {json.dumps({'token': piece, 'agent': agent}, ensure_ascii=False)}\n\n"
        yield f"data: {json.dumps({'done': True, 'full_text': full_text, 'agent': agent}, ensure_ascii=False)}\n\n"

    return StreamingResponse(_event_gen(), media_type="text/event-stream")


@router.get("/api/schemes/calendar")
def api_schemes_calendar():
    return {
        "deadlines": [
            {"scheme": "PM-KISAN 19th Installment e-KYC", "deadline": "Ongoing • Before Quarter Close", "urgency": "High", "office": "CSC / Block Agriculture Office"},
            {"scheme": "PMFBY Rabi Crop Insurance Cutoff", "deadline": "31 Dec (Sowing Certificate Required)", "urgency": "Urgent", "office": "Bank Branch / District Agri Officer"},
            {"scheme": "PMKSY 75% Drip Subsidy Batch", "deadline": "15 Jan Application Window", "urgency": "Medium", "office": "Horticulture / BDO Office"},
            {"scheme": "PKVY PGS-India Organic Cluster Audit", "deadline": "Monthly Cluster Verification", "urgency": "Normal", "office": "PGS Regional Council / KVK"},
        ],
        "kvk_centers": [
            {"name": "KVK Madhepura (Agwanpur)", "district": "Madhepura, Bihar", "helpline": "06476-222014", "services": "Free Soil Testing & Bio-Inputs"},
            {"name": "KVK Nadia (Gayeshpur)", "district": "Nadia, West Bengal", "helpline": "033-25891102", "services": "PGS Organic Seed Kits & Training"},
            {"name": "KVK Nashik (YCMOU Campus)", "district": "Nashik, Maharashtra", "helpline": "0253-2231662", "services": "Drip Irrigation & Onion Storage Clinic"},
            {"name": "KVK Patiala (Rauni)", "district": "Patiala, Punjab", "helpline": "0175-2225473", "services": "Zero-Tillage Wheat & Residue Management"},
        ],
    }


@router.get("/api/iot/telemetry")
def api_get_iot(user: dict = Depends(auth_deps.get_current_user)):
    return {"telemetry": db_extras.get_iot_latest(user["email"])}


@router.post("/api/iot/telemetry")
def api_post_iot(
    req: IotTelemetryRequest,
    user: dict = Depends(auth_deps.require_roles("farmer", "admin")),
):
    return {
        "telemetry": db_extras.record_iot_telemetry(
            farmer_email=user["email"],
            plot_name=req.plot_name,
            soil_moisture_pct=req.soil_moisture_pct,
            soil_ph=req.soil_ph,
            temp_c=req.temp_c,
            humidity_pct=req.humidity_pct,
            drip_valve_on=req.drip_valve_on,
        )
    }


@router.get("/api/chaupal")
def api_list_chaupal():
    return {"posts": db_extras.list_chaupal()}


@router.post("/api/chaupal")
def api_create_chaupal(
    req: ChaupalPostRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.get_current_user),
):
    post = db_extras.create_chaupal_post(
        email=user["email"],
        name=user.get("name") or user["email"].split("@")[0],
        role=user.get("role", "farmer"),
        language=req.language,
        title=req.title,
        content=req.content,
        audio_hint=req.audio_hint,
    )
    import main
    main.notify_admin_event(
        background_tasks,
        subject=f"[Chaupal Post] {req.title}",
        title="New Voice Chaupal Post Published",
        lines=[
            ("Author", f"{user.get('name') or user['email']} ({user['email']})"),
            ("Language", req.language),
            ("Title", req.title),
            ("Content", req.content[:240]),
        ],
    )
    return {"post": post}


@router.post("/api/chaupal/{post_id}/like")
def api_like_chaupal(post_id: int):
    try:
        return {"post": db_extras.like_chaupal_post(post_id)}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/api/chaupal/{post_id}/reply")
def api_reply_chaupal(
    post_id: int,
    req: ChaupalReplyRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(auth_deps.get_current_user),
):
    try:
        reply = db_extras.reply_chaupal_post(
            post_id=post_id,
            email=user["email"],
            name=user.get("name") or user["email"].split("@")[0],
            role=user.get("role", "farmer"),
            language=req.language,
            content=req.content,
        )
        import main
        main.notify_admin_event(
            background_tasks,
            subject=f"[Chaupal Reply] Post #{post_id}",
            title=f"New Reply on Chaupal Post #{post_id}",
            lines=[
                ("Author", f"{user.get('name') or user['email']} ({user['email']})"),
                ("Reply", req.content[:240]),
            ],
        )
        return {"reply": reply}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
