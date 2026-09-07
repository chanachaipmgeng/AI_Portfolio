#!/usr/bin/env python3
"""Run the full smoke suite against BASE_URL (default http://localhost:18080)."""

from __future__ import annotations

import importlib
import sys


SCRIPTS = [
    "verify_health",
    "verify_schema",
    "verify_contract",
    "verify_projects",
    "verify_graph",
    "verify_vector_index",
    "verify_admin_sync",
    "verify_chat",
    "verify_hardening",
]


def main() -> int:
    failed: list[str] = []
    for name in SCRIPTS:
        print(f"\n=== {name} ===")
        mod = importlib.import_module(name)
        try:
            code = int(mod.main())
        except SystemExit as exc:
            code = int(exc.code or 0)
        except Exception as exc:  # noqa: BLE001
            print(f"FAIL: {exc}", file=sys.stderr)
            code = 1
        if code != 0:
            failed.append(name)
            print(f"!!! {name} failed with {code}")
        else:
            print(f"=== {name} passed ===")

    if failed:
        print(f"\nFAILED: {', '.join(failed)}", file=sys.stderr)
        return 1
    print("\nAll verify scripts passed.")
    return 0


if __name__ == "__main__":
    # Ensure scripts/ is on path when invoked as python scripts/verify_all.py
    from pathlib import Path

    scripts_dir = Path(__file__).resolve().parent
    if str(scripts_dir) not in sys.path:
        sys.path.insert(0, str(scripts_dir))
    raise SystemExit(main())
