"""Unit tests for pgvector store gating (no live Postgres required)."""

from __future__ import annotations

import asyncio
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

from app.services.embeddings.service import GOOGLE_EMBEDDING_DIM
from app.services.rag.pgvector_dense import upsert_project_embedding


def test_upsert_skips_when_backend_neo4j() -> None:
    session = AsyncMock()

    async def _run() -> bool:
        with patch("app.services.rag.pgvector_dense.get_settings") as gs:
            gs.return_value = MagicMock(dense_backend="neo4j")
            return await upsert_project_embedding(session, uuid4(), [0.1] * GOOGLE_EMBEDDING_DIM)

    assert asyncio.run(_run()) is False
    session.execute.assert_not_called()


def test_upsert_skips_wrong_dims() -> None:
    session = AsyncMock()

    async def _run() -> bool:
        with patch("app.services.rag.pgvector_dense.get_settings") as gs:
            gs.return_value = MagicMock(dense_backend="pgvector")
            return await upsert_project_embedding(session, uuid4(), [0.1] * 64)

    assert asyncio.run(_run()) is False
    session.execute.assert_not_called()


def test_upsert_writes_when_pgvector_and_768() -> None:
    session = AsyncMock()
    session.execute = AsyncMock()

    async def _run() -> bool:
        with patch("app.services.rag.pgvector_dense.get_settings") as gs:
            gs.return_value = MagicMock(dense_backend="pgvector")
            return await upsert_project_embedding(session, uuid4(), [0.01] * GOOGLE_EMBEDDING_DIM)

    assert asyncio.run(_run()) is True
    session.execute.assert_awaited()
