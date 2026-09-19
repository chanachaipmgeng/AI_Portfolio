from __future__ import annotations

import json
import logging
from typing import Any, Literal

from app.core.redis_client import get_redis
from app.core.settings import get_settings
from app.services.embeddings.service import cosine_similarity, embed_text, embedding_provider

logger = logging.getLogger(__name__)

_CACHE_KEY = "semcache:chat:entries"
_MAX_ENTRIES = 100

ChatLocale = Literal["en", "th"]


def _normalize_locale(locale: str | None) -> ChatLocale:
    return "th" if locale == "th" else "en"


def cache_entry_score(
    entry: dict[str, Any],
    *,
    question: str,
    locale: str | None,
    provider: str,
    query_vec: list[float],
    threshold: float,
) -> float | None:
    """Match score for one cache row, or None when locale/provider/similarity reject it."""
    if entry.get("provider") and entry.get("provider") != provider:
        return None
    if _normalize_locale(entry.get("locale")) != _normalize_locale(locale):
        return None
    stored_q = str(entry.get("question") or "").strip().casefold()
    want_q = question.strip().casefold()
    if stored_q and stored_q == want_q:
        return 1.0
    embedding = entry.get("embedding")
    if not isinstance(embedding, list):
        return None
    score = cosine_similarity(query_vec, [float(v) for v in embedding])
    if score >= threshold:
        return score
    return None


async def lookup_semantic_cache(
    question: str,
    locale: str | None = None,
    *,
    query_vec: list[float] | None = None,
) -> dict[str, Any] | None:
    settings = get_settings()
    threshold = settings.semantic_cache_similarity_threshold
    want_locale = _normalize_locale(locale)
    vec = query_vec if query_vec is not None else await embed_text(question, task_type="RETRIEVAL_QUERY")
    provider = embedding_provider()
    redis = get_redis()
    raw_entries = await redis.lrange(_CACHE_KEY, 0, _MAX_ENTRIES - 1)

    best: dict[str, Any] | None = None
    best_score = -1.0
    for raw in raw_entries:
        try:
            entry = json.loads(raw)
        except json.JSONDecodeError:
            continue
        score = cache_entry_score(
            entry,
            question=question,
            locale=want_locale,
            provider=provider,
            query_vec=vec,
            threshold=threshold,
        )
        if score is None or score <= best_score:
            continue
        best_score = score
        best = {
            "answer": entry.get("answer", ""),
            "sources": entry.get("sources", []),
            "score": score,
            "question": entry.get("question"),
            "locale": _normalize_locale(entry.get("locale")),
        }
        if score >= 1.0:
            break

    if best is not None:
        logger.info(
            "Semantic cache hit",
            extra={
                "event": "semcache_hit",
                "cached": True,
                "score": best_score,
                "locale": want_locale,
                "provider": provider,
            },
        )
    else:
        logger.info(
            "Semantic cache miss",
            extra={
                "event": "semcache_miss",
                "cached": False,
                "score": best_score if best_score >= 0 else None,
                "locale": want_locale,
                "provider": provider,
            },
        )
    return best


async def store_semantic_cache(
    question: str,
    answer: str,
    sources: list[dict[str, Any]],
    locale: str | None = None,
    *,
    embedding: list[float] | None = None,
) -> None:
    redis = get_redis()
    vec = (
        embedding
        if embedding is not None
        else await embed_text(question, task_type="RETRIEVAL_QUERY")
    )
    payload = json.dumps(
        {
            "question": question,
            "answer": answer,
            "sources": sources,
            "locale": _normalize_locale(locale),
            "embedding": vec,
            "provider": embedding_provider(),
        }
    )
    await redis.lpush(_CACHE_KEY, payload)
    await redis.ltrim(_CACHE_KEY, 0, _MAX_ENTRIES - 1)
    await redis.expire(_CACHE_KEY, 60 * 60 * 24)


async def invalidate_semantic_cache() -> None:
    """Drop chat semantic cache after content sync so answers cannot lag CMS updates."""
    redis = get_redis()
    await redis.delete(_CACHE_KEY)
