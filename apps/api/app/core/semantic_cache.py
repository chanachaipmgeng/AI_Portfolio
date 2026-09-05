from __future__ import annotations

import json
from typing import Any

from app.core.redis_client import get_redis
from app.core.settings import get_settings
from app.services.embeddings.service import cosine_similarity, embed_text, embedding_provider

_CACHE_KEY = "semcache:chat:entries"
_MAX_ENTRIES = 100


async def lookup_semantic_cache(question: str) -> dict[str, Any] | None:
    settings = get_settings()
    threshold = settings.semantic_cache_similarity_threshold
    query_vec = await embed_text(question)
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
        if entry.get("provider") and entry.get("provider") != provider:
            continue
        embedding = entry.get("embedding")
        if not isinstance(embedding, list):
            continue
        score = cosine_similarity(query_vec, [float(v) for v in embedding])
        if score >= threshold and score > best_score:
            best_score = score
            best = {
                "answer": entry.get("answer", ""),
                "sources": entry.get("sources", []),
                "score": score,
                "question": entry.get("question"),
            }
    return best


async def store_semantic_cache(question: str, answer: str, sources: list[dict[str, Any]]) -> None:
    redis = get_redis()
    payload = json.dumps(
        {
            "question": question,
            "answer": answer,
            "sources": sources,
            "embedding": await embed_text(question),
            "provider": embedding_provider(),
        }
    )
    await redis.lpush(_CACHE_KEY, payload)
    await redis.ltrim(_CACHE_KEY, 0, _MAX_ENTRIES - 1)
    await redis.expire(_CACHE_KEY, 60 * 60 * 24)
