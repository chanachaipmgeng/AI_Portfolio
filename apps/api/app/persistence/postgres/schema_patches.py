"""Lightweight schema patches for create_all deployments (no Alembic).

`Base.metadata.create_all` only creates *missing tables* — it never alters an
existing one. So every column added to `models.py` after a table first shipped
also needs an explicit `ADD COLUMN IF NOT EXISTS` below, or fresh deployments
work while long-lived databases silently lack the column.

`missing_columns()` closes that gap: it diffs the mapped metadata against
`information_schema` and is called at startup (logs) and by
`scripts/verify_schema.py` (fails the smoke suite).
"""

from __future__ import annotations

import logging

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.persistence.postgres.database import Base

logger = logging.getLogger(__name__)

# Ordered DDL. Keep one statement per line so review shows exactly what ships.
PATCH_STATEMENTS: tuple[str, ...] = (
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS cover_image_url VARCHAR(1024)",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS featured_rank INTEGER",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS preview_video_url VARCHAR(1024)",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS category VARCHAR(80)",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS client VARCHAR(160)",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS period VARCHAR(64)",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS gallery JSONB NOT NULL DEFAULT '[]'::jsonb",
    "CREATE INDEX IF NOT EXISTS ix_projects_category ON projects (category)",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS face_embedding JSONB",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS face_enrolled_at TIMESTAMPTZ",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS business_impact TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS i18n JSONB",
    "CREATE EXTENSION IF NOT EXISTS vector",
    "ALTER TABLE projects ADD COLUMN IF NOT EXISTS embedding vector(768)",
    "COMMENT ON COLUMN projects.embedding IS 'Optional pgvector dual-run store when DENSE_BACKEND=pgvector; Neo4j remains default ANN.'",
    "CREATE INDEX IF NOT EXISTS ix_projects_embedding_hnsw ON projects USING hnsw (embedding vector_cosine_ops)",
    "COMMENT ON COLUMN projects.i18n IS 'Optional locale overlays (e.g. th.title) — CMS body SoT stays English.'",
)


async def missing_columns(conn: AsyncConnection) -> dict[str, list[str]]:
    """Mapped columns that the live database does not have, keyed by table."""
    rows = await conn.execute(
        text(
            "SELECT table_name, column_name FROM information_schema.columns "
            "WHERE table_schema = current_schema()"
        )
    )
    live: dict[str, set[str]] = {}
    for table_name, column_name in rows:
        live.setdefault(table_name, set()).add(column_name)

    gaps: dict[str, list[str]] = {}
    for table in Base.metadata.sorted_tables:
        # A table absent entirely is create_all's job, not a patch gap.
        if table.name not in live:
            continue
        absent = sorted(c.name for c in table.columns if c.name not in live[table.name])
        if absent:
            gaps[table.name] = absent
    return gaps


async def ensure_schema_patches(conn: AsyncConnection) -> None:
    for sql in PATCH_STATEMENTS:
        try:
            await conn.execute(text(sql))
        except Exception:  # noqa: BLE001
            logger.exception("Schema patch failed: %s", sql)

    gaps = await missing_columns(conn)
    if gaps:
        logger.error(
            "Schema drift after patches — add ALTER TABLE statements to PATCH_STATEMENTS: %s",
            gaps,
        )
