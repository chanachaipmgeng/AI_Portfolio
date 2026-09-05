#!/usr/bin/env python3
"""Verify health endpoint dependency reporting."""

from __future__ import annotations

import sys

from verify_lib import BASE, fetch_json


def main() -> int:
    print(f"Checking health at {BASE}")
    status, headers, data, _ = fetch_json("/api/v1/health")
    assert status == 200, f"expected 200, got {status} body={data}"
    assert data is not None, "empty JSON"
    assert data.get("status") == "ok", data
    for key in ("postgres", "neo4j", "redis"):
        assert data.get(key) == "up", data
    assert headers.get("X-Request-ID") or headers.get("x-request-id"), "missing X-Request-ID"
    print("OK health", data)
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
