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
    want_q = question.strip().casefold()
    for raw in raw_entries:
        try:
            entry = json.loads(raw)
        except json.JSONDecodeError:
            continue
        if entry.get("provider") and entry.get("provider") != provider:
            continue
        # Legacy entries without locale are treated as English only.
        entry_locale = _normalize_locale(entry.get("locale"))
        if entry_locale != want_locale:
            continue
        stored_q = str(entry.get("question") or "").strip().casefold()
        # Exact question match is a hard hit (avoids embed noise / threshold edge cases).
        if stored_q and stored_q == want_q:
            best_score = 1.0
            best = {
                "answer": entry.get("answer", ""),
                "sources": entry.get("sources", []),
                "score": 1.0,
                "question": entry.get("question"),
                "locale": entry_locale,
            }
            break
        embedding = entry.get("embedding")
        if not isinstance(embedding, list):
            continue
        score = cosine_similarity(vec, [float(v) for v in embedding])
        if score >= threshold and score > best_score:
            best_score = score
            best = {
                "answer": entry.get("answer", ""),
                "sources": entry.get("sources", []),
                "score": score,
                "question": entry.get("question"),
                "locale": entry_locale,
            }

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
