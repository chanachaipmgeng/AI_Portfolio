"""Optional Genkit generator backend — Python stub delegates to raw stream_answer."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from typing import Any

from app.core.settings import get_settings
from app.services.rag.generator import HistoryTurn, stream_answer
from app.services.rag.hybrid import RetrievalHit

logger = logging.getLogger(__name__)


async def stream_answer_via_backend(
    question: str,
    hits: list[RetrievalHit],
    locale: str | None = None,
    history: list[HistoryTurn] | None = None,
) -> AsyncIterator[dict[str, Any]]:
    settings = get_settings()
    if settings.generator_backend.strip().lower() == "genkit":
        logger.info(
            "Genkit bridge (stub): delegating to raw Gemini stream_answer",
            extra={"locale": locale or "en"},
        )
    async for event in stream_answer(question, hits, locale, history=history):
        yield event
