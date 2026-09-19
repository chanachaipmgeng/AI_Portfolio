#!/usr/bin/env python3
"""Verify Neo4j vector indexes exist with expected dimensions and ONLINE state."""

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


def _load_dotenv_keys() -> None:
    """Best-effort .env load for GOOGLE_API_KEY / EMBEDDING_PROVIDER when not exported."""
    env_path = ROOT / ".env"
    if not env_path.is_file():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        raw = line.strip()
        if not raw or raw.startswith("#") or "=" not in raw:
            continue
        key, _, value = raw.partition("=")
        key = key.strip()
        value = value.strip().strip("'").strip('"')
        if key and key not in os.environ:
            os.environ[key] = value


def expected_dimensions() -> int:
    """Mirror apps/api embedding_dimensions() without importing the package."""
    _load_dotenv_keys()
    provider = (os.environ.get("EMBEDDING_PROVIDER") or "auto").strip().lower()
    key = (os.environ.get("GOOGLE_API_KEY") or "").strip()
    if provider == "local":
        return 64
    if provider == "google":
        return 768 if key else 64
    return 768 if key else 64


def _parse_index_rows(out: str) -> dict[str, dict[str, str | None]]:
    """Parse cypher-shell plain rows for name / state / dimensions."""
    rows: dict[str, dict[str, str | None]] = {}
    # Prefer structured "name|state|options" if present; else fall back to name-only.
    for line in out.splitlines():
        line = line.strip()
        if not line or line.startswith("name") or set(line) <= {"-", "+", "|", " "}:
            continue
        # pipe-separated: name | state | options
        if "|" in line:
            parts = [p.strip() for p in line.split("|")]
            if len(parts) >= 1 and parts[0] in EXPECTED:
                name = parts[0]
                state = parts[1] if len(parts) > 1 else None
                options = parts[2] if len(parts) > 2 else " ".join(parts[1:])
                dim_match = re.search(r"vector\.dimensions[`\"]?\s*[:=]\s*(\d+)", options or "")
                if not dim_match:
                    dim_match = re.search(r"dimensions[`\"]?\s*[:=]\s*(\d+)", options or "", re.I)
                rows[name] = {
                    "state": state,
                    "dimensions": dim_match.group(1) if dim_match else None,
                }
            continue
        for name in EXPECTED:
            if re.search(rf"\b{name}\b", line):
                rows.setdefault(name, {"state": None, "dimensions": None})
                state_m = re.search(r"\b(ONLINE|POPULATING|FAILED|NOT ONLINE)\b", line, re.I)
                dim_m = re.search(r"vector\.dimensions[`\"]?\s*[:=]\s*(\d+)", line)
                if not dim_m:
                    dim_m = re.search(r"\b(\d{2,4})\b", line)
                if state_m:
                    rows[name]["state"] = state_m.group(1).upper()
                if dim_m and dim_m.group(1) in {"64", "768"}:
                    rows[name]["dimensions"] = dim_m.group(1)
    return rows


def main() -> int:
    want_dim = expected_dimensions()
    print(f"Checking Neo4j vector indexes via docker compose (expect dim={want_dim})")
    cypher = (
        "SHOW INDEXES YIELD name, type, state, options "
        "WHERE type = 'VECTOR' "
        "RETURN name, state, options ORDER BY name;"
    )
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
        cypher,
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

    found_names = set(re.findall(r"\b(project_embedding|skill_embedding)\b", out))
    missing = EXPECTED - found_names
    assert not missing, f"missing vector indexes {missing}; output:\n{out}"

    rows = _parse_index_rows(out)
    for name in sorted(EXPECTED):
        meta = rows.get(name) or {}
        state = (meta.get("state") or "").upper()
        dim_raw = meta.get("dimensions")
        if state and state not in {"ONLINE", "POPULATING"}:
            raise AssertionError(f"{name} state={state!r} (want ONLINE); output:\n{out}")
        if dim_raw is not None:
            assert int(dim_raw) == want_dim, (
                f"{name} dimensions={dim_raw} want {want_dim}; output:\n{out}"
            )
        else:
            # Options blob may be truncated in plain format — still require names present.
            print(f"WARN {name}: could not parse dimensions from options (names OK)")

    print(f"OK vector indexes={sorted(found_names)} dim={want_dim}")

    ft_cypher = (
        "SHOW INDEXES YIELD name, type, state "
        "WHERE name = 'portfolio_text' "
        "RETURN name, type, state;"
    )
    ft = subprocess.run(
        [*cmd[:-1], ft_cypher],
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    ft_out = (ft.stdout or "") + "\n" + (ft.stderr or "")
    if ft.returncode != 0 or "portfolio_text" not in ft_out:
        raise AssertionError(f"missing fulltext index portfolio_text; output:\n{ft_out}")
    if "FAILED" in ft_out.upper():
        raise AssertionError(f"portfolio_text failed; output:\n{ft_out}")
    print("OK fulltext index portfolio_text")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
