"""A small in-memory, per-user sliding-window rate limiter.

Good for a single backend process. If you run several instances, move this to Redis or similar.
"""

import time
from collections import defaultdict, deque
from collections.abc import Callable
from threading import Lock
from typing import Annotated

from fastapi import Depends, HTTPException, status

from app.api.deps import CurrentUser
from app.core.config import get_settings


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: tuple[str, str], limit: int, window: float = 60.0) -> float | None:
        """Record a hit. Returns None if allowed, else seconds until the next slot frees up."""
        now = time.monotonic()
        with self._lock:
            hits = self._hits[key]
            while hits and now - hits[0] >= window:
                hits.popleft()
            if len(hits) >= limit:
                return window - (now - hits[0])
            hits.append(now)
            return None

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = RateLimiter()


def rate_limit(bucket: str) -> Callable[..., None]:
    """Dependency: limit a user to N requests per minute in `bucket` (chat/generate/upload)."""

    def dependency(user: CurrentUser) -> None:
        limit = getattr(get_settings(), f"rate_limit_{bucket}_per_minute")
        retry = limiter.check((str(user.id), bucket), limit)
        if retry is not None:
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                f"Too many requests. Please wait {int(retry) + 1} seconds and try again.",
                {"Retry-After": str(int(retry) + 1)},
            )

    return dependency


ChatLimit = Annotated[None, Depends(rate_limit("chat"))]
GenerateLimit = Annotated[None, Depends(rate_limit("generate"))]
UploadLimit = Annotated[None, Depends(rate_limit("upload"))]
