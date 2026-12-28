import os
import threading
import time
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from fastapi import Depends, HTTPException, Request, Response

JWT_SECRET = os.getenv("JWT_SECRET", "dev-krishi-sarthi-secret-change-me")
SESSION_COOKIE_NAME = "ks_session"


def set_session_cookie(response: Response, token: str) -> None:
    ttl_seconds = max(1, int(os.getenv("JWT_EXPIRY_HOURS", "12"))) * 3600
    is_prod = bool(os.getenv("RENDER") or os.getenv("HTTPS_COOKIES", "").lower() in {"1", "true", "yes"})
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=ttl_seconds,
        httponly=True,
        secure=is_prod,
        samesite="none" if is_prod else "lax",
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    is_prod = bool(os.getenv("RENDER") or os.getenv("HTTPS_COOKIES", "").lower() in {"1", "true", "yes"})
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        secure=is_prod,
        samesite="none" if is_prod else "lax",
    )


def issue_token(user: dict) -> str:
    """Create a 12-hour signed HS256 JWT token for an authenticated user."""
    ttl_hours = max(1, int(os.getenv("JWT_EXPIRY_HOURS", "12")))
    payload = {
        "sub": user.get("email") or user.get("phone") or user.get("name", "user"),
        "email": (user.get("email") or "").strip().lower(),
        "phone": user.get("phone", ""),
        "role": user.get("role", "customer"),
        "name": user.get("name", ""),
        "exp": datetime.now(timezone.utc) + timedelta(hours=ttl_hours),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid authentication token.")


def _extract_bearer(request: Request) -> Optional[str]:
    auth = request.headers.get("Authorization", "")
    if auth:
        parts = auth.split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer" and parts[1].strip():
            return parts[1].strip()
    cookie_tok = (request.cookies.get(SESSION_COOKIE_NAME) or "").strip()
    return cookie_tok or None


def get_optional_user(request: Request) -> Optional[dict]:
    token = _extract_bearer(request)
    if not token:
        return None
    return decode_token(token)


def get_current_user(request: Request) -> dict:
    token = _extract_bearer(request)
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required. Please sign in.")
    return decode_token(token)


def get_admin_emails() -> set[str]:
    raw = os.getenv("ADMIN_EMAILS", "kumarishav1456@gmail.com,krishisarthii@gmail.com")
    return {e.strip().lower() for e in raw.split(",") if e.strip()}


def is_admin_email(email: str) -> bool:
    return (email or "").strip().lower() in get_admin_emails()


def assert_admin_allowed(email: str, role: str) -> None:
    if (role or "").strip().lower() == "admin" and not is_admin_email(email):
        raise HTTPException(
            status_code=403,
            detail="Admin access is restricted to authorized Krishi-Sarthi admin emails only.",
        )


def require_roles(*allowed_roles: str):
    allowed = {r.lower() for r in allowed_roles}

    def _checker(user: dict = Depends(get_current_user)) -> dict:
        role = (user.get("role") or "customer").lower()
        email = (user.get("email") or "").strip().lower()
        if "admin" in allowed and is_admin_email(email):
            return user
        if role not in allowed:
            raise HTTPException(
                status_code=403,
                detail=f"Requires role: {', '.join(sorted(allowed))}. Current role: {role}.",
            )
        if role == "admin" and not is_admin_email(email):
            raise HTTPException(
                status_code=403,
                detail="Admin access is restricted to authorized Krishi-Sarthi admin emails only.",
            )
        return user

    return _checker


class InMemoryRateLimiter:
    """Thread-safe sliding window rate limiter keyed by bucket + client IP."""

    def __init__(self):
        self._lock = threading.Lock()
        self._hits: dict[str, list[float]] = {}

    def check(self, key: str, max_requests: int, window_seconds: int) -> None:
        if os.getenv("KRISHI_DISABLE_RATE_LIMIT") == "1":
            return
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            recent = [ts for ts in self._hits.get(key, []) if ts > cutoff]
            if len(recent) >= max_requests:
                raise HTTPException(
                    status_code=429,
                    detail="Too many requests. Please wait a few seconds and retry.",
                )
            recent.append(now)
            self._hits[key] = recent

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = InMemoryRateLimiter()


def rate_limit(bucket: str, max_requests: int = 30, window_seconds: int = 60):
    def _dep(request: Request) -> None:
        client_ip = request.client.host if request.client else "local"
        limiter.check(f"{bucket}:{client_ip}", max_requests=max_requests, window_seconds=window_seconds)

    return _dep
