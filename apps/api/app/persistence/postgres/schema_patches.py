"""Lightweight schema patches for create_all deployments (no Alembic)."""

from __future__ import annotations

import logging

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

logger = logging.getLogger(__name__)


async def ensure_schema_patches(conn: AsyncConnection) -> None:
    statements = [
        "ALTER TABLE projects ADD COLUMN IF NOT EXISTS cover_image_url VARCHAR(1024)",
        "ALTER TABLE projects ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE projects ADD COLUMN IF NOT EXISTS featured_rank INTEGER",
        "ALTER TABLE projects ADD COLUMN IF NOT EXISTS preview_video_url VARCHAR(1024)",
    ]
    for sql in statements:
        try:
            await conn.execute(text(sql))
        except Exception:  # noqa: BLE001
            logger.exception("Schema patch failed: %s", sql)
