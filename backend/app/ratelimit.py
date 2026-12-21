import time
from collections import defaultdict, deque

from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

# requests per minute per ip, /chat is tighter since it hits the llm quota
LIMITS = {
    "/chat": 60,
    "/predict": 60,
}
# global cap on top, so rotating ips through proxies still can't drain the quota.
# kept generous so one abuser doesn't lock everyone else out for long
GLOBAL_LIMITS = {
    "/chat": 120,
    "/predict": 240,
}
WINDOW = 60


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app):
        super().__init__(app)
        self.hits = defaultdict(deque)

    def _full(self, key, limit, now):
        bucket = self.hits[key]
        while bucket and bucket[0] <= now - WINDOW:
            bucket.popleft()
        if not bucket and key[0] != "global":
            del self.hits[key]
            return False
        return len(bucket) >= limit

    async def dispatch(self, request, call_next):
        path = request.url.path
        limit = LIMITS.get(path)
        if limit is None:
            return await call_next(request)

        ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        if self._full((ip, path), limit, now) or self._full(
            ("global", path), GLOBAL_LIMITS[path], now
        ):
            return JSONResponse(
                status_code=429,
                headers={"Retry-After": str(WINDOW)},
                content={
                    "error": {
                        "code": "RATE_LIMITED",
                        "message": "Too many requests, slow down",
                        "details": {},
                    }
                },
            )

        self.hits[(ip, path)].append(now)
        self.hits[("global", path)].append(now)
        return await call_next(request)
