"""Baseline revision — tables still created via create_all at startup.

Revision ID: 0001_baseline
Revises:
Create Date: 2026-09-22

Alembic is optional dual-run with `schema_patches.PATCH_STATEMENTS`. This empty
upgrade documents the shipping baseline; incremental migrations can follow in
new revisions without removing startup patches until cutover.
"""

from __future__ import annotations

from typing import Sequence, Union

revision: str = "0001_baseline"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
