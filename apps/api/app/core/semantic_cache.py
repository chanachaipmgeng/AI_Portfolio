from __future__ import annotations

import asyncio
import hashlib
import json
import logging
from typing import Any, Literal

from app.core.redis_client import get_redis
from app.core.settings import get_settings
from app.services.embeddings.service import cosine_similarity, embed_text, embedding_provider
from app.services.rag.prompts import PROMPT_VERSION

logger = logging.getLogger(__name__)

_CACHE_KEY = "semcache:chat:entries"
_INDEX_KEY = "semcache:chat:index"
_MAX_ENTRIES = 100
_TTL_SECONDS = 60 * 60 * 24
_FLIGHT_WAIT_S = 45.0

ChatLocale = Literal["en", "th"]

_flight_guard = asyncio.Lock()
_inflight: dict[str, asyncio.Future[Any]] = {}


def _normalize_locale(locale: str | None) -> ChatLocale:
    return "th" if locale == "th" else "en"


def exact_cache_key(question: str, locale: str | None, provider: str | None = None) -> str:
    """Stable hash for an exact question. Same key coalesces in-flight Asks."""
    prov = provider if provider is not None else embedding_provider()
    raw = f"{PROMPT_VERSION}|{_normalize_locale(locale)}|{prov}|{question.strip().casefold()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


async def begin_singleflight(key: str) -> tuple[bool, asyncio.Future[Any]]:
    """One leader per key. Followers await the future the leader completes."""
    async with _flight_guard:
        current = _inflight.get(key)
        if current is not None and not current.done():
            return False, current
        fut: asyncio.Future[Any] = asyncio.get_running_loop().create_future()
        _inflight[key] = fut
        return True, fut


def end_singleflight(key: str, result: Any = None, error: BaseException | None = None) -> None:
    fut = _inflight.pop(key, None)
    if fut is None or fut.done():
        return
    if error is not None:
        fut.set_exception(error)
    else:
        fut.set_result(result)


def flight_wait_seconds() -> float:
    return _FLIGHT_WAIT_S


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
    if str(entry.get("promptVersion") or "v1") != PROMPT_VERSION:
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


def _hit_from_entry(entry: dict[str, Any], score: float) -> dict[str, Any]:
    return {
        "answer": entry.get("answer", ""),
        "sources": entry.get("sources", []),
        "score": score,
        "question": entry.get("question"),
        "locale": _normalize_locale(entry.get("locale")),
    }


def _log_cache(hit: bool, *, score: float | None, locale: str, provider: str) -> None:
    if hit:
        logger.info(
            "Semantic cache hit",
            extra={
                "event": "semcache_hit",
                "cached": True,
                "score": score,
                "locale": locale,
                "provider": provider,
            },
        )
    else:
        logger.info(
            "Semantic cache miss",
            extra={
                "event": "semcache_miss",
                "cached": False,
                "score": score,
                "locale": locale,
                "provider": provider,
            },
        )


async def lookup_exact_cache(question: str, locale: str | None = None) -> dict[str, Any] | None:
    """Hash-index hit for the same question. Does not embed or scan the list."""
    provider = embedding_provider()
    want_locale = _normalize_locale(locale)
    redis = get_redis()
    raw = await redis.hget(_INDEX_KEY, exact_cache_key(question, want_locale, provider))
    if not raw:
        return None
    try:
        entry = json.loads(raw)
    except json.JSONDecodeError:
        return None
    if not isinstance(entry, dict):
        return None
    score = cache_entry_score(
        entry,
        question=question,
        locale=want_locale,
        provider=provider,
        query_vec=[],
        threshold=1.0,
    )
    if score is None:
        return None
    _log_cache(True, score=score, locale=want_locale, provider=provider)
    return _hit_from_entry(entry, score)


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
        best = _hit_from_entry(entry, score)
        if score >= 1.0:
            break

    _log_cache(best is not None, score=best_score if best_score >= 0 else None, locale=want_locale, provider=provider)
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
            "promptVersion": PROMPT_VERSION,
        }
    )
    await redis.lpush(_CACHE_KEY, payload)
    await redis.ltrim(_CACHE_KEY, 0, _MAX_ENTRIES - 1)
    kept = await redis.lrange(_CACHE_KEY, 0, _MAX_ENTRIES - 1)
    mapping: dict[str, str] = {}
    for raw in kept:
        try:
            entry = json.loads(raw)
        except json.JSONDecodeError:
            continue
        if not isinstance(entry, dict):
            continue
        field = exact_cache_key(
            str(entry.get("question") or ""),
            entry.get("locale"),
            str(entry.get("provider") or ""),
        )
        mapping[field] = raw
    pipe = redis.pipeline()
    pipe.delete(_INDEX_KEY)
    if mapping:
        pipe.hset(_INDEX_KEY, mapping=mapping)
    pipe.expire(_CACHE_KEY, _TTL_SECONDS)
    pipe.expire(_INDEX_KEY, _TTL_SECONDS)
    await pipe.execute()


async def invalidate_semantic_cache() -> None:
    """Drop chat semantic cache after content sync so answers cannot lag CMS updates."""
    redis = get_redis()
    await redis.delete(_CACHE_KEY, _INDEX_KEY)
