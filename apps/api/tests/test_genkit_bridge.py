"""Genkit bridge stays a flag-gated delegate to raw stream_answer."""

from __future__ import annotations

import asyncio
from unittest.mock import MagicMock, patch

from app.services.rag.genkit_bridge import stream_answer_via_backend
from app.services.rag.hybrid import RetrievalHit


def test_genkit_flag_delegates_to_raw() -> None:
    hit = RetrievalHit(
        id="p1",
        label="Demo",
        kind="Project",
        text="context",
        score=0.9,
        channel="dense",
    )

    async def fake_stream(*_a, **_k):
        yield {"type": "token", "text": "hi"}
        yield {"type": "done", "answer": "hi"}

    async def _run():
        with (
            patch("app.services.rag.genkit_bridge.get_settings") as gs,
            patch("app.services.rag.genkit_bridge.stream_answer", side_effect=fake_stream) as raw,
        ):
            gs.return_value = MagicMock(generator_backend="genkit")
            events = [e async for e in stream_answer_via_backend("q", [hit], locale="en")]
            return events, raw

    events, raw = asyncio.run(_run())
    assert [e["type"] for e in events] == ["token", "done"]
    raw.assert_called_once()
