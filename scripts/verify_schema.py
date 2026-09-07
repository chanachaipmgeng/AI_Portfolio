#!/usr/bin/env python3
"""Verify the live Postgres schema still matches the SQLAlchemy models.

This repo has no Alembic: `create_all` adds missing tables and
`schema_patches.PATCH_STATEMENTS` adds missing columns. Forgetting a patch is
invisible on a fresh database and only breaks long-lived ones, so run the diff
inside the api container where the real model metadata lives.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

PROBE = """
import asyncio, json
from app.persistence.postgres import models as _models  # noqa: F401  (register tables)
from app.persistence.postgres.database import Base, engine
from app.persistence.postgres.schema_patches import missing_columns

async def main():
    async with engine.begin() as conn:
        gaps = await missing_columns(conn)
    print("RESULT " + json.dumps({
        "gaps": gaps,
        "tables": len(Base.metadata.sorted_tables),
        "columns": sum(len(t.columns) for t in Base.metadata.sorted_tables),
    }))

asyncio.run(main())
"""


def main() -> int:
    print("Checking model/database schema drift via docker compose")
    try:
        proc = subprocess.run(
            ["docker", "compose", "exec", "-T", "api", "python", "-c", PROBE],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=120,
            check=False,
        )
    except FileNotFoundError as exc:
        raise AssertionError(f"docker not available: {exc}") from exc

    out = (proc.stdout or "") + "\n" + (proc.stderr or "")
    assert proc.returncode == 0, f"probe failed ({proc.returncode}): {out}"

    line = next((ln for ln in out.splitlines() if ln.startswith("RESULT ")), None)
    assert line, f"probe produced no result: {out}"

    import json

    result = json.loads(line[len("RESULT ") :])
    gaps = result["gaps"]
    assert not gaps, (
        f"columns mapped in models.py but absent from the database: {gaps}\n"
        "Add matching ALTER TABLE ... ADD COLUMN IF NOT EXISTS to "
        "apps/api/app/persistence/postgres/schema_patches.py"
    )
    print(f"OK schema in sync (tables={result['tables']} columns={result['columns']})")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
