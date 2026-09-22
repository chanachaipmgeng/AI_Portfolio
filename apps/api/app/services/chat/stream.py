"""Chat SSE event loop — cache, singleflight, retrieve, generate (route wraps as SSE)."""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import AsyncIterator
from typing import Any

from app.core.metrics import inc_chat_ask, observe_chat_phase
from app.core.semantic_cache import (
    begin_singleflight,
    end_singleflight,
    exact_cache_key,
    flight_wait_seconds,
    lookup_exact_cache,
    lookup_semantic_cache,
    store_semantic_cache,
)
from app.services.embeddings.service import embed_text
from app.services.rag.generator import rewrite_question, suggestions_from_sources
from app.services.rag.genkit_bridge import stream_answer_via_backend
from app.services.rag.hybrid import hybrid_retrieve
from app.services.rag.prompts import PROMPT_VERSION

logger = logging.getLogger(__name__)


def _elapsed_ms(started: float) -> int:
    return max(0, int((time.perf_counter() - started) * 1000))


def _timing_fields(embed_ms: int, retrieve_ms: int, generate_ms: int) -> dict[str, int]:
    return {"embedMs": embed_ms, "retrieveMs": retrieve_ms, "generateMs": generate_ms}


def _log_timings(
    *,
    request_id: str | None,
    embed_ms: int,
    retrieve_ms: int,
    generate_ms: int,
    cached: bool,
    locale: str | None = None,
) -> None:
    logger.info(
        "Chat phase timings",
        extra={
            "event": "chat_timings",
            "request_id": request_id,
            "embed_ms": embed_ms,
            "retrieve_ms": retrieve_ms,
            "generate_ms": generate_ms,
            "cached": cached,
        },
    )
    observe_chat_phase("embed", embed_ms / 1000.0)
    observe_chat_phase("retrieve", retrieve_ms / 1000.0)
    observe_chat_phase("generate", generate_ms / 1000.0)
    inc_chat_ask(cached=cached, locale=locale or "en")


async def iter_chat_events(
    *,
    question: str,
    history: list[dict[str, str]],
    locale: str | None,
    request_id: str | None = None,
    client_ip: str | None = None,
) -> AsyncIterator[dict[str, Any]]:
    """Yield chat SSE payload dicts (`type` status|meta|token|done|suggestions|error)."""
    use_cache = len(history) == 0
    embed_ms = 0
    retrieve_ms = 0
    generate_ms = 0
    flight_key: str | None = None
    flight_leader = False
    query_vec: list[float] | None = None

    async def replay(cached: dict) -> AsyncIterator[dict[str, Any]]:
        answer = str(cached.get("answer") or "")
        sources = cached.get("sources") or []
        _log_timings(
            request_id=request_id,
            embed_ms=embed_ms,
            retrieve_ms=0,
            generate_ms=0,
            cached=True,
            locale=locale,
        )
        yield {
            "type": "meta",
            "cached": True,
            "score": cached.get("score"),
            "sources": sources,
            "promptVersion": PROMPT_VERSION,
        }
        for i in range(0, len(answer), 28):
            yield {"type": "token", "text": answer[i : i + 28]}
            await asyncio.sleep(0.012)
        yield {
            "type": "done",
            "answer": answer,
            "cached": True,
            "sources": sources,
            **_timing_fields(embed_ms, 0, 0),
        }
        chips = suggestions_from_sources(
            sources if isinstance(sources, list) else [],
            locale,
        )
        if chips:
            yield {"type": "suggestions", "items": chips}

    try:
        retrieve_question = question
        cached: dict | None = None
        if not use_cache:
            yield {"type": "status", "stage": "retrieving"}
            retrieve_question = await rewrite_question(question, history, locale)

        if use_cache:
            yield {"type": "status", "stage": "looking_cache"}
            cached = await lookup_exact_cache(question, locale)
            if cached is None:
                flight_key = exact_cache_key(question, locale)
                flight_leader, fut = await begin_singleflight(flight_key)
                if not flight_leader:
                    waited = await asyncio.wait_for(asyncio.shield(fut), flight_wait_seconds())
                    if isinstance(waited, dict) and "answer" in waited:
                        cached = waited
                    else:
                        raise RuntimeError("coalesced chat produced no answer")

        if cached is None:
            started = time.perf_counter()
            query_vec = await embed_text(retrieve_question, task_type="RETRIEVAL_QUERY")
            embed_ms = _elapsed_ms(started)
            if use_cache:
                cached = await lookup_semantic_cache(question, locale, query_vec=query_vec)

        if cached is not None:
            if flight_leader and flight_key:
                end_singleflight(flight_key, cached)
                flight_leader = False
            async for chunk in replay(cached):
                yield chunk
            return

        if use_cache:
            yield {"type": "status", "stage": "retrieving"}
        started = time.perf_counter()
        hits = await hybrid_retrieve(retrieve_question, locale=locale, query_vec=query_vec)
        retrieve_ms = _elapsed_ms(started)
        yield {"type": "status", "stage": "generating"}
        final_answer = ""
        final_sources: list = []
        started = time.perf_counter()
        async for event in stream_answer_via_backend(question, hits, locale, history=history):
            if event.get("type") == "done":
                generate_ms = _elapsed_ms(started)
                final_answer = str(event.get("answer") or "")
                final_sources = list(event.get("sources") or [])
                event = {**event, **_timing_fields(embed_ms, retrieve_ms, generate_ms)}
                _log_timings(
                    request_id=request_id,
                    embed_ms=embed_ms,
                    retrieve_ms=retrieve_ms,
                    generate_ms=generate_ms,
                    cached=False,
                    locale=locale,
                )
                if use_cache and final_answer and query_vec is not None:
                    try:
                        await store_semantic_cache(
                            question,
                            final_answer,
                            final_sources,
                            locale,
                            embedding=query_vec,
                        )
                    except Exception:  # noqa: BLE001
                        logger.exception("Semantic cache store failed")
                if flight_leader and flight_key:
                    end_singleflight(
                        flight_key,
                        {
                            "answer": final_answer,
                            "sources": final_sources,
                            "score": 1.0,
                        },
                    )
                    flight_leader = False
            yield event
        if flight_leader and flight_key:
            end_singleflight(
                flight_key,
                {"answer": final_answer, "sources": final_sources, "score": 1.0},
            )
            flight_leader = False
    except Exception as exc:  # noqa: BLE001
        if flight_leader and flight_key:
            end_singleflight(flight_key, error=exc)
            flight_leader = False
        logger.exception(
            "Chat stream failed",
            extra={
                "request_id": request_id,
                "client_ip": client_ip,
                "event": "chat_stream_error",
            },
        )
        yield {
            "type": "error",
            "message": "Chat failed",
            "detail": "An unexpected error occurred. Please try again.",
            "requestId": request_id,
        }
