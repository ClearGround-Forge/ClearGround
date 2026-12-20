import time
from collections import defaultdict, deque

from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

# requests per minute per ip, /chat is tighter since it hits the llm quota
LIMITS = {
    "/chat": 20,
    "/predict": 60,
}
WINDOW = 60


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app):
        super().__init__(app)
        self.hits = defaultdict(deque)

    async def dispatch(self, request, call_next):
        limit = LIMITS.get(request.url.path)
        if limit is None:
            return await call_next(request)

        ip = request.client.host if request.client else "unknown"
        key = (ip, request.url.path)
        now = time.monotonic()
        bucket = self.hits[key]
        while bucket and bucket[0] <= now - WINDOW:
            bucket.popleft()

        if len(bucket) >= limit:
            return JSONResponse(
                status_code=429,
                content={
                    "error": {
                        "code": "RATE_LIMITED",
                        "message": "Too many requests, slow down",
                        "details": {},
                    }
                },
            )

        bucket.append(now)
        return await call_next(request)
