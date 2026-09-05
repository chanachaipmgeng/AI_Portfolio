from __future__ import annotations

from app.core.redis_client import get_redis
from app.core.settings import get_settings


async def allow_chat_request(ip: str) -> tuple[bool, int]:
    """
    Sliding-window rate limit: at most N requests per 60s per IP.
    Returns (allowed, remaining).
    """
    settings = get_settings()
    limit = settings.chat_rate_limit_per_minute
    redis = get_redis()
    key = f"ratelimit:chat:{ip}"
    count = int(await redis.incr(key))
    if count == 1:
        await redis.expire(key, 60)
    remaining = max(limit - count, 0)
    return count <= limit, remaining
