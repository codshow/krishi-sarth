import json
import os
import requests
from typing import TypedDict
from dotenv import load_dotenv
from langchain_groq import ChatGroq
from langchain_core.messages import SystemMessage, HumanMessage
from langgraph.graph import StateGraph, END
from tools import SCHEMES_DB

load_dotenv()

LANG_CODE_MAP = {
    "en": "English",
    "hi": "Hindi",
    "mai": "Maithili",
    "bho": "Bhojpuri",
    "bn": "Bengali",
    "mr": "Marathi",
    "gu": "Gujarati",
    "pa": "Punjabi",
    "ta": "Tamil",
    "te": "Telugu",
    "kn": "Kannada",
    "ml": "Malayalam",
    "or": "Odia",
    "as": "Assamese",
}

_TRANSLATION_CACHE: dict[tuple[str, str], str] = {}


def invoke_with_fallback(messages, prefer_multilingual=False, max_tokens=700):
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key or api_key == "your_actual_groq_api_key":
        raise ValueError("GROQ_API_KEY is missing in backend/.env")

    models = (
        ["qwen/qwen3.8-27b", "openai/gpt-oss-120b", "openai/gpt-oss-20b"]
        if prefer_multilingual
        else ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"]
    )
    last_err = None
    for m in models:
        try:
            llm = ChatGroq(model=m, temperature=0.3, max_tokens=max_tokens, api_key=api_key)
            res = llm.invoke(messages)
            if res and res.content and res.content.strip():
                return res
        except Exception as e:
            last_err = e
    raise last_err or ValueError("All Groq models failed")


def translate_texts_batch(texts: list[str], target_lang_code: str) -> list[str]:
    code = (target_lang_code or "en").strip().lower()
    lang_name = LANG_CODE_MAP.get(code, code)
    if code == "en" or not texts:
        return texts

    uncached_indices = []
    uncached_texts = []
    results = list(texts)
    for idx, txt in enumerate(texts):
        cached = _TRANSLATION_CACHE.get((code, txt))
        if cached is not None:
            results[idx] = cached
        elif txt and txt.strip():
            uncached_indices.append(idx)
            uncached_texts.append(txt)

    if not uncached_texts:
        return results

    chunk_size = 25
    for start in range(0, len(uncached_texts), chunk_size):
        chunk_texts = uncached_texts[start : start + chunk_size]
        chunk_indices = uncached_indices[start : start + chunk_size]
        prompt = (
            f"You are an expert translator for Indian agricultural technology. "
            f"Translate EVERY string in the provided JSON array into natural, accurate {lang_name} using its native script "
            f"(keep numbers, ₹ symbols, acronyms like PM-KISAN, KCC, PKVY, PMFBY, PMKSY, BDO, UPI, APMC, PDF, OTP intact). "
            f"Return ONLY a valid JSON array of the exact same length ({len(chunk_texts)}) with no markdown fences or commentary."
        )
        try:
            res = invoke_with_fallback(
                [
                    SystemMessage(content=prompt),
                    HumanMessage(content=json.dumps(chunk_texts, ensure_ascii=False)),
                ],
                prefer_multilingual=True,
                max_tokens=3000,
            )
            raw = res.content.strip()
            if raw.startswith("```"):
                raw = raw.split("\n", 1)[-1]
                if raw.endswith("```"):
                    raw = raw[:-3]
                raw = raw.strip()
            parsed = json.loads(raw)
            if isinstance(parsed, list) and len(parsed) == len(chunk_texts):
                for idx, orig, tr in zip(chunk_indices, chunk_texts, parsed):
                    tr_str = str(tr or orig)
                    results[idx] = tr_str
                    _TRANSLATION_CACHE[(code, orig)] = tr_str
        except Exception as e:
            print(f"[Translate Fallback {code}] {e}")

    return results


class AgentState(TypedDict):
    query: str
    language: str
    selected_agent: str
    context_data: str
    response: str


def router_node(state: AgentState) -> AgentState:
    if state.get("selected_agent") and state["selected_agent"] != "auto":
        return state

    prompt = (
        "Classify the farmer's query into ONE lowercase key: "
        "vani, yojna_mitra, mandi_sarathi, patra_lekhak, krishi_vigyan, or siddha_vyapar. "
        "Reply with ONLY the key."
    )
    res = invoke_with_fallback([SystemMessage(content=prompt), HumanMessage(content=state["query"])])
    chosen = res.content.strip().lower()
    valid = {"vani", "yojna_mitra", "mandi_sarathi", "patra_lekhak", "krishi_vigyan", "siddha_vyapar"}
    state["selected_agent"] = chosen if chosen in valid else "vani"
    return state


def execute_agent_node(state: AgentState) -> AgentState:
    agent = state["selected_agent"]
    lang = state.get("language", "English")
    query = state["query"]
    extra = state.get("context_data", "")

    role_map = {
        "vani": "You are Vani, a warm, helpful agriculture assistant for Indian farmers.",
        "yojna_mitra": f"You are Yojna-Mitra, a subsidy and document auditor for Indian farmers. Schemes: {SCHEMES_DB}.",
        "mandi_sarathi": f"You are Mandi-Sarathi, a crop market analyst. Market data: {extra}.",
        "patra_lekhak": "You are Patra-Lekhak, an official application letter writer for Indian farmers.",
        "krishi_vigyan": f"You are Krishi-Vigyan, an expert agronomist. Field diagnostics: {extra}.",
        "siddha_vyapar": f"You are Siddha-Vyapar, a direct farm-to-city sales & logistics advisor. Data: {extra}.",
    }

    if lang == "Hindi":
        lang_wrapper = (
            f"{role_map.get(agent, role_map['vani'])}\n"
            "निर्देश: आपको अपना पूरा उत्तर केवल शुद्ध हिंदी (देवनागरी लिपि) में लिखना है। अंग्रेजी वाक्यों का उपयोग बिल्कुल न करें। "
            "किसान भाई से आत्मीय और सरल भाषा में 4-6 वाक्यों में बात करें। तापमान और इकाइयों को शब्दों में लिखें। टेबल या #/* का उपयोग न करें।"
        )
        user_msg = f"किसान का प्रश्न: {query}\nविवरण: {extra}\n(कृपया पूरा उत्तर केवल हिंदी देवनागरी में दें)"
    elif lang == "Bengali":
        lang_wrapper = (
            f"{role_map.get(agent, role_map['vani'])}\n"
            "নির্দেশ: আপনার সম্পূর্ণ উত্তর শুধুমাত্র বিশুদ্ধ বাংলা লিপিতে লিখুন। কোনো ইংরেজি বাক্য ব্যবহার করবেন না। "
            "কৃষক ভাইয়ের সাথে সহজ ও আন্তরিক ভাষায় ৪-৬টি বাক্যে কথা বলুন। টেবিল বা #/* ব্যবহার করবেন না।"
        )
        user_msg = f"কৃষকের প্রশ্ন: {query}\nতথ্য: {extra}\n(সম্পূর্ণ উত্তর শুধুমাত্র বাংলায় দিন)"
    elif lang != "English":
        lang_wrapper = (
            f"{role_map.get(agent, role_map['vani'])}\n"
            f"IMPORTANT: Write your ENTIRE reply ONLY in natural {lang} using the native {lang} script. "
            "Do NOT reply in English. Speak warmly to the farmer in 4-6 concise sentences suitable for voice playback, without markdown tables, #, or *."
        )
        user_msg = f"Farmer Message: {query}\nContext: {extra}\n(Reply strictly in {lang})"
    else:
        lang_wrapper = (
            f"{role_map.get(agent, role_map['vani'])}\n"
            "Reply warmly in clear English. Keep it concise (4-6 sentences), conversational for voice playback, and avoid markdown tables, #, or *."
        )
        user_msg = f"Farmer Message: {query}\nContext: {extra}"

    res = invoke_with_fallback(
        [SystemMessage(content=lang_wrapper), HumanMessage(content=user_msg)],
        prefer_multilingual=(lang != "English"),
    )
    state["response"] = res.content.strip()
    return state


workflow = StateGraph(AgentState)
workflow.add_node("router", router_node)
workflow.add_node("agent_executor", execute_agent_node)
workflow.set_entry_point("router")
workflow.add_edge("router", "agent_executor")
workflow.add_edge("agent_executor", END)
krishi_graph = workflow.compile()

WHISPER_LANG_MAP = {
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
    "as": "as",
}


def transcribe_audio_bytes(
    audio_bytes: bytes,
    filename: str = "voice.webm",
    content_type: str = "audio/webm",
    language_code: str = "en",
) -> str:
    """Transcribe farmer/customer speech using Groq Whisper models across Indian languages."""
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key or api_key == "your_actual_groq_api_key":
        raise ValueError("GROQ_API_KEY is missing in backend/.env")

    code = (language_code or "en").strip().lower()
    hint = WHISPER_LANG_MAP.get(code)
    url = "https://api.groq.com/openai/v1/audio/transcriptions"
    headers = {"Authorization": f"Bearer {api_key}"}

    last_err = None
    for model in ("whisper-large-v3-turbo", "whisper-large-v3"):
        data = {
            "model": model,
            "response_format": "json",
            "prompt": "Krishi-Sarthi Indian organic farming, mandi prices, wheat, paddy, tomato, PM-KISAN, KCC.",
        }
        if hint:
            data["language"] = hint
        try:
            res = requests.post(
                url,
                headers=headers,
                files={"file": (filename or "voice.webm", audio_bytes, content_type or "audio/webm")},
                data=data,
                timeout=25,
            )
            if res.status_code == 400 and "language" in data:
                # Retry auto-detection if a language tag is rejected by a model
                data.pop("language", None)
                res = requests.post(
                    url,
                    headers=headers,
                    files={"file": (filename or "voice.webm", audio_bytes, content_type or "audio/webm")},
                    data=data,
                    timeout=25,
                )
            if res.status_code == 200:
                return (res.json().get("text") or "").strip()
            last_err = RuntimeError(f"Groq Whisper HTTP {res.status_code}: {res.text[:200]}")
        except Exception as exc:
            last_err = exc
    raise last_err or RuntimeError("Speech transcription failed")
