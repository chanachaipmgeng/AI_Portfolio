"""pgvector HNSW index for dual-run dense retrieve.

Revision ID: 0003_pgvector_hnsw
Revises: 0002_projects_i18n
Create Date: 2026-09-22
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op

revision: str = "0003_pgvector_hnsw"
down_revision: Union[str, None] = "0002_projects_i18n"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.execute("ALTER TABLE projects ADD COLUMN IF NOT EXISTS embedding vector(768)")
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_projects_embedding_hnsw "
        "ON projects USING hnsw (embedding vector_cosine_ops)"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_projects_embedding_hnsw")
