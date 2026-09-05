#!/usr/bin/env python3
"""Verify Redis chat rate limit via the public edge URL (Nginx + Redis)."""

from __future__ import annotations

import json
import sys
import time
import uuid

from verify_lib import BASE, fetch


def chat(question: str) -> int:
    status, _, _ = fetch(
        "/api/v1/chat/stream",
        method="POST",
        body=json.dumps({"question": question}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        timeout=60,
    )
    return status


def main() -> int:
    print(f"Checking Redis/Nginx chat limit at {BASE}")
    codes = []
    for i in range(8):
        code = chat(f"redis-rate-check-{time.time()}-{uuid.uuid4()}-{i}")
        codes.append(code)
        print(f"  attempt {i + 1}: {code}")
        if code == 429:
            break
        assert code == 200, codes
    assert 429 in codes, codes
    print("OK redis/edge 429")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
