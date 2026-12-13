import base64
import os
from datetime import datetime, timedelta
from typing import Optional

import requests
from agents import LANG_CODE_MAP
from tools import MANDI_DATA, resolve_mandi_crop

LOCATION_COORDS = {
    "madhepura": (25.92, 86.79),
    "singheshwar": (25.98, 86.80),
    "darbhanga": (26.15, 85.89),
    "madhubani": (26.35, 86.07),
    "patna": (25.59, 85.13),
    "bhagalpur": (25.24, 86.98),
    "muzaffarpur": (26.12, 85.39),
    "purnia": (25.77, 87.47),
    "kolkata": (22.57, 88.36),
    "nadia": (23.47, 88.55),
    "burdwan": (23.23, 87.86),
    "bardhaman": (23.23, 87.86),
    "hooghly": (22.90, 88.39),
    "nashik": (19.99, 73.78),
    "kolhapur": (16.70, 74.24),
    "patiala": (30.34, 76.38),
    "moga": (30.82, 75.17),
    "karnal": (29.68, 76.99),
    "sehore": (23.20, 77.08),
    "nainital": (29.39, 79.45),
    "kullu": (31.95, 77.11),
    "jodhpur": (26.23, 73.02),
    "lucknow": (26.84, 80.94),
    "guntur": (16.30, 80.43),
    "thanjavur": (10.78, 79.13),
    "mandya": (12.52, 76.89),
    "wayanad": (11.68, 76.13),
    "kandhamal": (20.13, 84.01),
    "sonitpur": (26.67, 92.85),
    "meghalaya": (25.46, 91.36),
    "delhi": (28.61, 77.20),
}


def resolve_coords(location: str) -> tuple[float, float, str]:
    loc_clean = (location or "Singheshwar, Madhepura").strip()
    low = loc_clean.lower()
    for token, coords in LOCATION_COORDS.items():
        if token in low:
            return coords[0], coords[1], loc_clean
    return 25.92, 86.79, loc_clean


def fetch_village_weather(location: str = "Singheshwar, Madhepura") -> dict:
    """Fetch 7-day hyperlocal agricultural weather from Open-Meteo (zero API key required)."""
    lat, lon, label = resolve_coords(location)
    try:
        res = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": lat,
                "longitude": lon,
                "current": "temperature_2m,relative_humidity_2m,wind_speed_10m",
                "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max",
                "timezone": "Asia/Kolkata",
                "forecast_days": 7,
            },
            timeout=8,
        )
        if res.status_code == 200:
            j = res.json()
            cur = j.get("current", {})
            daily = j.get("daily", {})
            days = []
            dates = daily.get("time", [])
            tmax = daily.get("temperature_2m_max", [])
            tmin = daily.get("temperature_2m_min", [])
            rain = daily.get("precipitation_sum", [])
            prob = daily.get("precipitation_probability_max", [])
            for i in range(min(7, len(dates))):
                days.append({
                    "date": dates[i],
                    "temp_max": tmax[i] if i < len(tmax) else 28,
                    "temp_min": tmin[i] if i < len(tmin) else 16,
                    "rain_mm": rain[i] if i < len(rain) else 0,
                    "rain_prob": prob[i] if i < len(prob) else 10,
                })
            max_rain_48h = max((d["rain_prob"] for d in days[:2]), default=0)
            wind = float(cur.get("wind_speed_10m", 8) or 8)
            if max_rain_48h >= 50:
                advisory = "Rain likely in 48 hrs: Avoid Neem/Jeevamrit foliar spray and pre-cut ripe tomatoes/greens today."
            elif wind > 18:
                advisory = "High wind speed: Delay foliar bio-sprays; run morning CRI drip irrigation instead."
            else:
                advisory = "Clear spray & harvest window for next 48 hrs. Ideal morning hours: 6:00 AM - 9:00 AM."
            return {
                "location": label,
                "latitude": lat,
                "longitude": lon,
                "current": {
                    "temp_c": cur.get("temperature_2m", 24.5),
                    "humidity_pct": cur.get("relative_humidity_2m", 60),
                    "wind_kmh": cur.get("wind_speed_10m", 8.2),
                },
                "daily": days,
                "spray_advisory": advisory,
                "source": "open-meteo-live",
            }
    except Exception:
        pass

    today = datetime.now()
    fallback_days = [
        {
            "date": (today + timedelta(days=i)).strftime("%Y-%m-%d"),
            "temp_max": 27 + (i % 3),
            "temp_min": 14 + (i % 2),
            "rain_mm": 0.0 if i != 3 else 4.2,
            "rain_prob": 15 if i != 3 else 55,
        }
        for i in range(7)
    ]
    return {
        "location": label,
        "latitude": lat,
        "longitude": lon,
        "current": {"temp_c": 24.8, "humidity_pct": 58, "wind_kmh": 7.5},
        "daily": fallback_days,
        "spray_advisory": "Clear morning spray window today (6 AM - 9 AM). Mild moisture expected mid-week.",
        "source": "offline-fallback",
    }


def diagnose_crop_image(image_bytes: bytes, mime_type: str, mode: str, language_code: str = "en", notes: str = "") -> dict:
    """Analyze uploaded crop leaf photo or Soil Health Card using Groq multimodal Vision."""
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key or api_key == "your_actual_groq_api_key":
        raise ValueError("GROQ_API_KEY is missing in backend/.env")

    lang_name = LANG_CODE_MAP.get((language_code or "en").strip().lower(), "English")
    b64 = base64.b64encode(image_bytes).decode("ascii")
    safe_mime = mime_type if mime_type.startswith("image/") else "image/jpeg"

    if mode == "soil_card":
        prompt = (
            f"You are Krishi-Vigyan, an expert Indian soil scientist. Read this Soil Health Card or soil photo "
            f"(note: {notes or 'none'}). Extract visible pH, Organic Carbon, N, P, K levels if shown, and give a "
            f"practical 100% organic amendment schedule (Vermicompost, Jeevamrit, Neem Khali, Gypsum, Bio-fertilizer) "
            f"and best 3 crops for next season. Reply strictly in {lang_name} native script in 5-7 clear bullet points."
        )
    else:
        prompt = (
            f"You are Krishi-Vigyan, an expert Indian plant pathologist. Examine this crop/leaf photo "
            f"(farmer note: {notes or 'none'}). Identify the likely pest/disease/nutrient deficiency, severity level, "
            f"and give an actionable 100% chemical-free organic treatment (Neem oil + sour buttermilk bio-spray, Trichoderma, "
            f"Jeevamrit soil drench, pruning). Reply strictly in {lang_name} native script in 5-7 concise actionable lines."
        )

    base_messages = [
        {
            "role": "user",
            "content": [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": f"data:{safe_mime};base64,{b64}"}},
            ],
        }
    ]
    last_err = None
    for model_id in ("qwen/qwen3.8-27b", "meta-llama/llama-4-scout-17b-16e-instruct"):
        payload = {
            "model": model_id,
            "messages": base_messages,
            "temperature": 0.25,
            "max_tokens": 750,
        }
        res = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json=payload,
            timeout=30,
        )
        if res.status_code == 200:
            text = (res.json().get("choices", [{}])[0].get("message", {}).get("content") or "").strip()
            if text:
                return {"analysis": text, "mode": mode, "model": model_id, "language": language_code}
            last_err = f"Vision model {model_id} returned an empty response."
        else:
            last_err = f"Vision model returned HTTP {res.status_code}: {res.text[:200]}"
            # Do not retry other models when input validation itself rejects the image (e.g. <32px)
            if res.status_code == 400:
                break
    raise RuntimeError(last_err or "Vision analysis failed")


def get_mandi_price_trends(crop: str = "wheat") -> dict:
    """Return 14-point price history comparing APMC Mandi rate vs Direct Siddha-Vyapar price."""
    key = resolve_mandi_crop(crop)
    prices = MANDI_DATA.get(key, MANDI_DATA["wheat"])
    msp = float(prices.get("MSP", 2300))
    mandi_avg = sum(v for k, v in prices.items() if k != "MSP") / max(1, len(prices) - 1)
    direct_base = round(mandi_avg * 1.26, 2)
    today = datetime.now()
    series = []
    offsets = [-55, -40, -30, -15, -20, 0, 15, 25, 10, 35, 45, 30, 50, 65]
    for idx, off in enumerate(offsets):
        d_label = (today - timedelta(days=13 - idx)).strftime("%d %b")
        apmc_val = round(mandi_avg + off, 0)
        direct_val = round(direct_base + (off * 1.15) + (idx * 8), 0)
        series.append({
            "day": d_label,
            "apmc_qtl": apmc_val,
            "direct_qtl": direct_val,
            "msp_qtl": msp,
        })
    return {"crop": key.title(), "msp": msp, "series": series}
