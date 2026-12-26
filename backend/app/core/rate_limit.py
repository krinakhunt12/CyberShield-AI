"""In-process sliding-window rate limiter (single instance; Redis-backed version planned)."""
import threading
import time
from collections import defaultdict, deque

from fastapi import Depends, Request

from app.core.config import Settings, get_settings
from app.core.errors import AppError


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def hit(self, key: str, limit: int, window: float) -> tuple[bool, int]:
        """Record a hit. Returns (allowed, retry_after_seconds)."""
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > window:
                q.popleft()
            if len(q) >= limit:
                return False, max(1, int(window - (now - q[0])))
            q.append(now)
            if len(self._hits) > 50_000:  # crude memory bound
                self._hits.clear()
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = SlidingWindowLimiter()


def client_ip(request: Request) -> str:
    # Proxy headers are intentionally NOT trusted (spoofable); configure the proxy to
    # preserve the peer address (e.g. uvicorn --proxy-headers --forwarded-allow-ips).
    return request.client.host if request.client else "unknown"


def rate_limit(name: str, kind: str = "sensitive"):
    """Dependency factory. kind: 'login' | 'sensitive'."""

    def dep(request: Request, settings: Settings = Depends(get_settings)) -> None:
        limit = settings.rate_limit_login if kind == "login" else settings.rate_limit_sensitive
        ok, retry = limiter.hit(f"{name}:{client_ip(request)}", limit, settings.rate_limit_window_seconds)
        if not ok:
            raise AppError(429, "rate_limited", "Too many requests. Please try again later.", {"Retry-After": str(retry)})

    return dep
