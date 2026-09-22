"""Unit tests for iter_chat_events — event order without an HTTP server."""

from __future__ import annotations

import asyncio
from unittest.mock import AsyncMock, MagicMock, patch

from app.services.chat.stream import iter_chat_events


async def _collect(agen):
    return [event async for event in agen]


def test_cache_hit_emits_meta_tokens_done_suggestions() -> None:
    cached = {
        "answer": "Hello world from cache",
        "sources": [{"id": "p1", "label": "Demo", "kind": "Project"}],
        "score": 0.99,
    }

    async def run() -> list:
        with (
            patch("app.services.chat.stream.lookup_exact_cache", new=AsyncMock(return_value=cached)),
            patch("app.services.chat.stream.suggestions_from_sources", return_value=["Follow up?"]),
            patch("app.services.chat.stream._log_timings"),
            patch("app.services.chat.stream.asyncio.sleep", new=AsyncMock()),
        ):
            return await _collect(
                iter_chat_events(question="What?", history=[], locale="en", request_id="r1")
            )

    events = asyncio.run(run())
    types = [e["type"] for e in events]
    assert types[0] == "status" and events[0]["stage"] == "looking_cache"
    assert "meta" in types
    assert types.count("token") >= 1
    assert "done" in types
    assert "suggestions" in types
    meta = next(e for e in events if e["type"] == "meta")
    assert meta["cached"] is True
    done = next(e for e in events if e["type"] == "done")
    assert done["answer"] == "Hello world from cache"
    assert done["cached"] is True


def test_history_skips_cache_and_retrieves() -> None:
    async def fake_stream(*_args, **_kwargs):
        yield {"type": "meta", "cached": False, "sources": [], "promptVersion": "test"}
        yield {"type": "token", "text": "Hi"}
        yield {"type": "done", "answer": "Hi", "sources": []}

    exact = AsyncMock()

    async def run() -> list:
        with (
            patch("app.services.chat.stream.rewrite_question", new=AsyncMock(return_value="rewritten")),
            patch("app.services.chat.stream.embed_text", new=AsyncMock(return_value=[0.1, 0.2])),
            patch("app.services.chat.stream.hybrid_retrieve", new=AsyncMock(return_value=[])),
            patch(
                "app.services.chat.stream.stream_answer_via_backend",
                side_effect=fake_stream,
            ),
            patch("app.services.chat.stream.lookup_exact_cache", new=exact),
            patch("app.services.chat.stream._log_timings"),
            patch("app.services.chat.stream.store_semantic_cache", new=AsyncMock()),
        ):
            return await _collect(
                iter_chat_events(
                    question="Follow up?",
                    history=[
                        {"role": "user", "text": "Earlier"},
                        {"role": "assistant", "text": "Ans"},
                    ],
                    locale="th",
                )
            )

    events = asyncio.run(run())
    exact.assert_not_awaited()
    types = [e["type"] for e in events]
    assert types[0] == "status" and events[0]["stage"] == "retrieving"
    assert "generating" in [e.get("stage") for e in events if e["type"] == "status"]
    assert "done" in types
    done = next(e for e in events if e["type"] == "done")
    assert "embedMs" in done and "retrieveMs" in done and "generateMs" in done


def test_miss_then_generate_stores_cache() -> None:
    async def fake_stream(*_args, **_kwargs):
        yield {"type": "meta", "cached": False, "sources": [{"id": "s1"}], "promptVersion": "v"}
        yield {"type": "token", "text": "Ans"}
        yield {"type": "done", "answer": "Ans", "sources": [{"id": "s1"}]}

    store = AsyncMock()

    async def run() -> list:
        with (
            patch("app.services.chat.stream.lookup_exact_cache", new=AsyncMock(return_value=None)),
            patch(
                "app.services.chat.stream.begin_singleflight",
                new=AsyncMock(return_value=(True, MagicMock())),
            ),
            patch("app.services.chat.stream.end_singleflight"),
            patch("app.services.chat.stream.embed_text", new=AsyncMock(return_value=[1.0])),
            patch("app.services.chat.stream.lookup_semantic_cache", new=AsyncMock(return_value=None)),
            patch("app.services.chat.stream.hybrid_retrieve", new=AsyncMock(return_value=[])),
            patch(
                "app.services.chat.stream.stream_answer_via_backend",
                side_effect=fake_stream,
            ),
            patch("app.services.chat.stream.store_semantic_cache", new=store),
            patch("app.services.chat.stream._log_timings"),
        ):
            return await _collect(iter_chat_events(question="Fresh?", history=[], locale="en"))

    events = asyncio.run(run())
    stages = [e.get("stage") for e in events if e["type"] == "status"]
    assert stages == ["looking_cache", "retrieving", "generating"]
    store.assert_awaited_once()
