"""Honest feedback→retrieval policy loop (not model fine-tuning)."""

from __future__ import annotations

import logging
from collections import Counter
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis_client import get_redis
from app.persistence.postgres.models import ChatFeedback

logger = logging.getLogger(__name__)

PENALTY_KEY = "feedback:penalties"
PENALTY_TTL_SECONDS = 60 * 60 * 24 * 45  # 45 days
LOOKBACK_DAYS = 30
# Each down vote multiplies score by this factor (capped).
DOWN_FACTOR = 0.82
MIN_SCORE_FACTOR = 0.35


async def apply_feedback_penalties(db: AsyncSession) -> dict[str, Any]:
    """Aggregate down-voted citation ids → Redis hash used by hybrid_retrieve."""
    cutoff = datetime.now(UTC) - timedelta(days=LOOKBACK_DAYS)
    result = await db.execute(
        select(ChatFeedback).where(
            ChatFeedback.rating == "down",
            ChatFeedback.created_at >= cutoff,
        )
    )
    rows = list(result.scalars().all())
    counts: Counter[str] = Counter()
    for row in rows:
        for src in row.sources or []:
            if not isinstance(src, dict):
                continue
            sid = str(src.get("id") or "").strip()
            if sid:
                counts[sid] += 1

    redis = get_redis()
    await redis.delete(PENALTY_KEY)
    payload = {sid: str(n) for sid, n in counts.items()}
    if payload:
        await redis.hset(PENALTY_KEY, mapping=payload)
        await redis.expire(PENALTY_KEY, PENALTY_TTL_SECONDS)

    top = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:12]
    logger.info("feedback penalties applied: sources=%s downs=%s", len(counts), len(rows))
    return {
        "ok": True,
        "downVotes": len(rows),
        "penalizedSources": len(counts),
        "top": [{"id": sid, "downs": n} for sid, n in top],
    }


async def load_penalty_factors() -> dict[str, float]:
    """Map source id → score multiplier in [MIN_SCORE_FACTOR, 1]."""
    try:
        redis = get_redis()
        raw = await redis.hgetall(PENALTY_KEY)
    except Exception:  # noqa: BLE001
        logger.exception("failed to load feedback penalties")
        return {}

    factors: dict[str, float] = {}
    for sid, count_s in raw.items():
        key = str(sid)
        try:
            downs = int(count_s)
        except (TypeError, ValueError):
            continue
        factor = DOWN_FACTOR**downs
        factors[key] = max(MIN_SCORE_FACTOR, factor)
    return factors


async def list_top_penalties(limit: int = 12) -> list[dict[str, Any]]:
    try:
        redis = get_redis()
        raw = await redis.hgetall(PENALTY_KEY)
    except Exception:  # noqa: BLE001
        return []
    items: list[tuple[str, int]] = []
    for sid, count_s in raw.items():
        key = str(sid)
        try:
            downs = int(count_s)
        except (TypeError, ValueError):
            continue
        items.append((key, downs))
    items.sort(key=lambda kv: (-kv[1], kv[0]))
    return [{"id": sid, "downs": n} for sid, n in items[:limit]]
