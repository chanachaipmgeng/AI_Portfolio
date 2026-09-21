"""Add projects.i18n JSONB for optional locale overlays.

Revision ID: 0002_projects_i18n
Revises: 0001_baseline
Create Date: 2026-09-22

Idempotent (IF NOT EXISTS) so dual-run with schema_patches is safe on existing volumes.
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op

revision: str = "0002_projects_i18n"
down_revision: Union[str, None] = "0001_baseline"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TABLE projects ADD COLUMN IF NOT EXISTS i18n JSONB")
    op.execute(
        "COMMENT ON COLUMN projects.i18n IS "
        "'Optional locale overlays (e.g. th.title) — CMS body SoT stays English.'"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE projects DROP COLUMN IF EXISTS i18n")
