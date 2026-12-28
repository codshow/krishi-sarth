import json
import logging
import os
import threading
import time
import uuid
from collections import deque
from typing import Any, Callable, Optional

from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider

# ---------------------------------------------------------------------------
# 1. STRUCTURED JSON LOGGING (#27)
# ---------------------------------------------------------------------------
class _JsonLogFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for attr in ("request_id", "trace_id", "method", "path", "status_code", "duration_ms"):
            val = getattr(record, attr, None)
            if val is not None:
                payload[attr] = val
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)


def get_structured_logger(name: str = "krishi_sarthi") -> logging.Logger:
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(_JsonLogFormatter())
        logger.addHandler(handler)
        logger.setLevel(getattr(logging, (os.getenv("LOG_LEVEL") or "INFO").upper(), logging.INFO))
        logger.propagate = False
    return logger


logger = get_structured_logger()

# ---------------------------------------------------------------------------
# 2. OPENTELEMETRY TRACING (#28)
# ---------------------------------------------------------------------------
_TRACER_INITIALIZED = False


def get_tracer():
    global _TRACER_INITIALIZED
    if not _TRACER_INITIALIZED:
        provider = TracerProvider(resource=Resource.create({"service.name": "krishi-sarthi-api"}))
        trace.set_tracer_provider(provider)
        _TRACER_INITIALIZED = True
    return trace.get_tracer("krishi-sarthi-api")


# ---------------------------------------------------------------------------
# 3. REDIS CACHE WITH AUTOMATIC IN-MEMORY TTL FALLBACK (#1, #22)
# ---------------------------------------------------------------------------
class CacheBackend:
    """Uses Redis when REDIS_URL is configured; falls back cleanly to in-memory TTL cache."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._mem: dict[str, tuple[float, str]] = {}
        self._redis = None
        redis_url = (os.getenv("REDIS_URL") or "").strip()
        if redis_url:
            try:
                import redis

                client = redis.Redis.from_url(redis_url, decode_responses=True, socket_connect_timeout=2, socket_timeout=2)
                client.ping()
                self._redis = client
                logger.info("Connected to Redis cache backend")
            except Exception as exc:
                logger.warning(f"Redis unavailable ({exc}); using in-memory TTL cache")

    @property
    def backend_name(self) -> str:
        return "redis" if self._redis is not None else "memory"

    def get_json(self, key: str) -> Optional[Any]:
        if self._redis is not None:
            try:
                raw = self._redis.get(key)
                return json.loads(raw) if raw is not None else None
            except Exception:
                pass
        now = time.time()
        with self._lock:
            entry = self._mem.get(key)
            if not entry:
                return None
            exp, raw = entry
            if now > exp:
                self._mem.pop(key, None)
                return None
            return json.loads(raw)

    def set_json(self, key: str, value: Any, ttl_seconds: int = 60) -> None:
        raw = json.dumps(value, default=str)
        if self._redis is not None:
            try:
                self._redis.setex(key, ttl_seconds, raw)
                return
            except Exception:
                pass
        with self._lock:
            if len(self._mem) > 500:
                self._mem.clear()
            self._mem[key] = (time.time() + ttl_seconds, raw)

    def delete_prefix(self, prefix: str) -> None:
        if self._redis is not None:
            try:
                for k in self._redis.scan_iter(match=f"{prefix}*"):
                    self._redis.delete(k)
            except Exception:
                pass
        with self._lock:
            for k in [k for k in self._mem if k.startswith(prefix)]:
                self._mem.pop(k, None)


cache = CacheBackend()


# ---------------------------------------------------------------------------
# 4. IDEMPOTENCY KEY STORE (#25)
# ---------------------------------------------------------------------------
class IdempotencyStore:
    def __init__(self, backend: CacheBackend) -> None:
        self._cache = backend

    def get(self, scope: str, key: str) -> Optional[Any]:
        clean = (key or "").strip()
        if not clean:
            return None
        return self._cache.get_json(f"idemp:{scope}:{clean}")

    def set(self, scope: str, key: str, response_body: Any, ttl_seconds: int = 600) -> None:
        clean = (key or "").strip()
        if not clean:
            return
        self._cache.set_json(f"idemp:{scope}:{clean}", response_body, ttl_seconds=ttl_seconds)


idempotency_store = IdempotencyStore(cache)


# ---------------------------------------------------------------------------
# 5. CIRCUIT BREAKER (#24)
# ---------------------------------------------------------------------------
class CircuitOpenError(RuntimeError):
    pass


class CircuitBreaker:
    """Thread-safe circuit breaker (CLOSED -> OPEN -> HALF_OPEN) for external APIs."""

    def __init__(self, name: str, failure_threshold: int = 4, recovery_seconds: int = 45) -> None:
        self.name = name
        self.failure_threshold = failure_threshold
        self.recovery_seconds = recovery_seconds
        self._lock = threading.Lock()
        self._failures = 0
        self._state = "CLOSED"
        self._opened_at = 0.0

    @property
    def state(self) -> str:
        with self._lock:
            if self._state == "OPEN" and (time.time() - self._opened_at) >= self.recovery_seconds:
                self._state = "HALF_OPEN"
            return self._state

    def allow_request(self) -> bool:
        return self.state != "OPEN"

    def record_success(self) -> None:
        with self._lock:
            self._failures = 0
            self._state = "CLOSED"

    def record_failure(self) -> None:
        with self._lock:
            self._failures += 1
            if self._failures >= self.failure_threshold:
                self._state = "OPEN"
                self._opened_at = time.time()

    def call(self, fn: Callable[..., Any], *args, **kwargs) -> Any:
        if not self.allow_request():
            raise CircuitOpenError(f"Circuit breaker '{self.name}' is OPEN")
        try:
            res = fn(*args, **kwargs)
            self.record_success()
            return res
        except Exception:
            self.record_failure()
            raise


shiprocket_breaker = CircuitBreaker("shiprocket", failure_threshold=4, recovery_seconds=45)
email_breaker = CircuitBreaker("email_smtp_brevo", failure_threshold=5, recovery_seconds=60)
ai_breaker = CircuitBreaker("groq_ai", failure_threshold=4, recovery_seconds=30)


# ---------------------------------------------------------------------------
# 6. P50 / P95 / P99 LATENCY MONITOR (#32)
# ---------------------------------------------------------------------------
class LatencyMonitor:
    def __init__(self, max_samples: int = 2000) -> None:
        self._lock = threading.Lock()
        self._samples: deque[float] = deque(maxlen=max_samples)
        self._total_requests = 0
        self._error_requests = 0

    def record(self, duration_ms: float, status_code: int) -> None:
        with self._lock:
            self._samples.append(round(duration_ms, 2))
            self._total_requests += 1
            if status_code >= 500:
                self._error_requests += 1

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            vals = sorted(self._samples)
            n = len(vals)
            def pct(p: float) -> float:
                if not n:
                    return 0.0
                idx = min(n - 1, max(0, int(round((p / 100.0) * (n - 1)))))
                return vals[idx]
            return {
                "total_requests": self._total_requests,
                "error_5xx_requests": self._error_requests,
                "sample_count": n,
                "p50_ms": pct(50),
                "p95_ms": pct(95),
                "p99_ms": pct(99),
                "cache_backend": cache.backend_name,
                "circuits": {
                    "shiprocket": shiprocket_breaker.state,
                    "email": email_breaker.state,
                    "groq_ai": ai_breaker.state,
                },
            }


latency_monitor = LatencyMonitor()


def new_request_id() -> str:
    return uuid.uuid4().hex[:12]
