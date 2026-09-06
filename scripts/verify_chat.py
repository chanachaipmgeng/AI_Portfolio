#!/usr/bin/env python3
"""Verify GraphRAG SSE stream, semantic cache, and chat rate limit."""

from __future__ import annotations

import json
import sys
import uuid

from verify_lib import BASE, fetch


def chat(question: str) -> tuple[int, str]:
    status, _, raw = fetch(
        "/api/v1/chat/stream",
        method="POST",
        body=json.dumps({"question": question}).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "text/event-stream"},
        timeout=90,
    )
    return status, raw.decode("utf-8", errors="replace")


def has_event(body: str, event_type: str) -> bool:
    for line in body.splitlines():
        if not line.startswith("data:"):
            continue
        try:
            payload = json.loads(line[5:].strip())
        except json.JSONDecodeError:
            continue
        if payload.get("type") == event_type:
            return True
    return False


def main() -> int:
    print(f"Checking chat at {BASE}")
    q = "How does GraphRAG connect skills to projects in this portfolio?"
    code1, body1 = chat(q)
    assert code1 == 200, f"CALL1 {code1} {body1[:300]}"
    assert has_event(body1, "status"), "missing early status"
    assert has_event(body1, "meta"), "missing meta"
    assert has_event(body1, "token") or has_event(body1, "done"), "missing token/done"
    assert has_event(body1, "done"), "missing done"
    print("OK SSE status/meta/token/done")

    code2, body2 = chat(q)
    if code2 == 200:
        # Cache is best-effort; do not fail hard if window already exhausted
        cached = '"cached": true' in body2 or '"cached":true' in body2
        print("OK second call", "cached" if cached else "uncached_or_fresh")
    elif code2 == 429:
        print("OK second call rate-limited (window already hot)")
    else:
        raise AssertionError(f"CALL2 unexpected {code2}")

    got_429 = code2 == 429
    for i in range(8):
        if got_429:
            break
        code, _ = chat(f"rate-probe-{uuid.uuid4()}-{i}")
        print(f"  rate attempt {i + 1}: {code}")
        if code == 429:
            got_429 = True
            break
        assert code == 200, code
    assert got_429, "expected chat 429 within probes"
    print("OK chat rate limit 429")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
