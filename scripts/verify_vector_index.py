#!/usr/bin/env python3
"""Verify Neo4j vector indexes exist (via docker compose cypher-shell)."""

from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXPECTED = {"project_embedding", "skill_embedding"}


def _neo4j_password() -> str:
    return os.environ.get("NEO4J_PASSWORD", "change-me-neo4j")


def main() -> int:
    print("Checking Neo4j vector indexes via docker compose")
    cmd = [
        "docker",
        "compose",
        "exec",
        "-T",
        "neo4j",
        "cypher-shell",
        "-u",
        os.environ.get("NEO4J_USER", "neo4j"),
        "-p",
        _neo4j_password(),
        "--format",
        "plain",
        "SHOW VECTOR INDEXES YIELD name RETURN name ORDER BY name;",
    ]
    try:
        proc = subprocess.run(
            cmd,
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
    except FileNotFoundError as exc:
        raise AssertionError(f"docker not available: {exc}") from exc

    out = (proc.stdout or "") + "\n" + (proc.stderr or "")
    if proc.returncode != 0:
        raise AssertionError(f"cypher-shell failed ({proc.returncode}): {out}")

    found = set(re.findall(r"\b(project_embedding|skill_embedding)\b", out))
    missing = EXPECTED - found
    assert not missing, f"missing vector indexes {missing}; output:\n{out}"
    print(f"OK vector indexes={sorted(found)}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
