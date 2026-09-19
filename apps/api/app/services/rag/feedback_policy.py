"""Honest feedback→retrieval policy loop (not model fine-tuning)."""

from __future__ import annotations

import asyncio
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
APPLY_PENDING_KEY = "feedback:apply:pending"
APPLY_DEBOUNCE_SECONDS = 4
APPLY_PENDING_TTL_SECONDS = 45
LOOKBACK_DAYS = 30
# Each down vote multiplies score by this factor (capped).
DOWN_FACTOR = 0.82
MIN_SCORE_FACTOR = 0.35


def canonical_source_id(raw: str) -> str:
    """Dense and graph channels must share one id so a thumb-down hits both."""
    sid = (raw or "").strip()
    if sid.startswith("project:"):
        rest = sid.split(":", 1)[1].strip()
        return rest or sid
    if sid.startswith("graph:"):
        parts = sid.split(":")
        if len(parts) >= 2 and parts[1].strip():
            return parts[1].strip()
    return sid


def penalty_factor(downs: int) -> float:
    if downs <= 0:
        return 1.0
    return max(MIN_SCORE_FACTOR, DOWN_FACTOR**downs)


def factor_for_source(factors: dict[str, float], source_id: str) -> float:
    """Match the live id and a legacy `project:{id}` key already stored in Redis."""
    canon = canonical_source_id(source_id)
    candidates = (source_id, canon, f"project:{canon}")
    found = [factors[key] for key in candidates if key in factors]
    return min(found) if found else 1.0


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
            sid = canonical_source_id(str(src.get("id") or ""))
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


async def try_acquire_apply_slot() -> bool:
    """True when this thumb-down should start the debounced apply. Others coalesce."""
    try:
        redis = get_redis()
        acquired = await redis.set(APPLY_PENDING_KEY, "1", nx=True, ex=APPLY_PENDING_TTL_SECONDS)
    except Exception:  # noqa: BLE001
        logger.exception("failed to acquire feedback apply slot")
        return False
    return bool(acquired)


async def debounced_apply() -> None:
    """Wait so a burst of downs is one Redis write. Admin Apply stays immediate."""
    from app.persistence.postgres.database import SessionLocal

    await asyncio.sleep(APPLY_DEBOUNCE_SECONDS)
    try:
        async with SessionLocal() as db:
            await apply_feedback_penalties(db)
    except Exception:  # noqa: BLE001
        logger.exception("debounced feedback apply failed")
    finally:
        try:
            await get_redis().delete(APPLY_PENDING_KEY)
        except Exception:  # noqa: BLE001
            logger.exception("failed to release feedback apply slot")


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
        factor = penalty_factor(downs)
        for alias in (key, canonical_source_id(key)):
            previous = factors.get(alias)
            factors[alias] = factor if previous is None else min(previous, factor)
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
