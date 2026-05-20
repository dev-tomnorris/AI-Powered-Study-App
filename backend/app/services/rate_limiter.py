import time

from fastapi import HTTPException


class InMemoryRateLimiter:
    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._timestamps: list[float] = []

    def check(self) -> None:
        now = time.time()
        self._timestamps = [
            timestamp
            for timestamp in self._timestamps
            if now - timestamp < self.window_seconds
        ]
        if len(self._timestamps) >= self.max_requests:
            raise HTTPException(
                status_code=429,
                detail=f"AI explain rate limit exceeded ({self.max_requests} per hour)",
            )
        self._timestamps.append(now)

    def reset(self) -> None:
        self._timestamps.clear()
