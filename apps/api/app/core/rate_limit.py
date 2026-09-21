from __future__ import annotations

from app.core.metrics import inc_rate_limit
from app.core.redis_client import get_redis
from app.core.settings import get_settings


async def allow_rate_limited(
    *,
    bucket: str,
    ip: str,
    limit: int | None = None,
) -> tuple[bool, int]:
    """
    Fixed-window rate limit: at most N requests per 60s per IP per bucket.
    Returns (allowed, remaining).
    """
    settings = get_settings()
    cap = limit if limit is not None else settings.chat_rate_limit_per_minute
    redis = get_redis()
    key = f"ratelimit:{bucket}:{ip}"
    count = int(await redis.incr(key))
    if count == 1:
        await redis.expire(key, 60)
    remaining = max(cap - count, 0)
    allowed = count <= cap
    if not allowed:
        inc_rate_limit(bucket)
    return allowed, remaining


async def allow_chat_request(ip: str) -> tuple[bool, int]:
    return await allow_rate_limited(bucket="chat", ip=ip)


async def allow_stt_request(ip: str) -> tuple[bool, int]:
    settings = get_settings()
    return await allow_rate_limited(
        bucket="stt",
        ip=ip,
        limit=settings.stt_rate_limit_per_minute,
    )


async def allow_tts_request(ip: str) -> tuple[bool, int]:
    settings = get_settings()
    return await allow_rate_limited(
        bucket="tts",
        ip=ip,
        limit=settings.tts_rate_limit_per_minute,
    )


async def allow_face_login_request(ip: str) -> tuple[bool, int]:
    settings = get_settings()
    return await allow_rate_limited(
        bucket="face-login",
        ip=ip,
        limit=settings.face_login_rate_limit_per_minute,
    )


def chat_rate_limit_detail() -> str:
    limit = get_settings().chat_rate_limit_per_minute
    return f"Rate limit exceeded: max {limit} chat requests per minute per IP"


def stt_rate_limit_detail() -> str:
    limit = get_settings().stt_rate_limit_per_minute
    return f"Rate limit exceeded: max {limit} speech-to-text requests per minute per IP"


def tts_rate_limit_detail() -> str:
    limit = get_settings().tts_rate_limit_per_minute
    return f"Rate limit exceeded: max {limit} speech requests per minute per IP"
