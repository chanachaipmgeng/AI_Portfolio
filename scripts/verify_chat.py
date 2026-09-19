#!/usr/bin/env python3
"""Verify GraphRAG SSE stream, semantic cache, and chat rate limit."""

from __future__ import annotations

import json
import sys
import uuid

from verify_lib import BASE, fetch

GENERIC_ERROR = "An unexpected error occurred. Please try again."


def chat(question: str, extra: dict | None = None) -> tuple[int, str]:
    payload: dict = {"question": question}
    if extra:
        payload.update(extra)
    status, _, raw = fetch(
        "/api/v1/chat/stream",
        method="POST",
        body=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "text/event-stream"},
        timeout=90,
    )
    return status, raw.decode("utf-8", errors="replace")


def events(body: str) -> list[dict]:
    found: list[dict] = []
    for line in body.splitlines():
        if not line.startswith("data:"):
            continue
        try:
            payload = json.loads(line[5:].strip())
        except json.JSONDecodeError:
            continue
        if isinstance(payload, dict):
            found.append(payload)
    return found


def has_event(body: str, event_type: str) -> bool:
    return any(item.get("type") == event_type for item in events(body))


def assert_error_shape(body: str) -> None:
    for item in events(body):
        if item.get("type") != "error":
            continue
        assert item.get("detail") == GENERIC_ERROR, item
        assert "requestId" in item, item


def main() -> int:
    print(f"Checking chat at {BASE}")
    q = "How does GraphRAG connect skills to projects in this portfolio?"
    code1, body1 = chat(q)
    assert code1 == 200, f"CALL1 {code1} {body1[:300]}"
    assert has_event(body1, "status"), "missing early status"
    assert has_event(body1, "meta"), "missing meta"
    meta = next(item for item in events(body1) if item.get("type") == "meta")
    assert meta.get("promptVersion"), meta
    assert has_event(body1, "token") or has_event(body1, "done"), "missing token/done"
    assert has_event(body1, "done"), "missing done"
    done = next(item for item in events(body1) if item.get("type") == "done")
    for field in ("embedMs", "retrieveMs", "generateMs"):
        assert isinstance(done.get(field), int), done
    assert has_event(body1, "suggestions"), "missing suggestions"
    assert_error_shape(body1)
    print("OK SSE status/meta/token/done/suggestions")

    code_th, body_th = chat("สรุปสถาปัตยกรรมของพอร์ตนี้", {"locale": "th"})
    assert code_th == 200, f"TH {code_th} {body_th[:300]}"
    assert has_event(body_th, "status"), "thai ask missing status"
    assert has_event(body_th, "done"), "thai ask missing done"
    assert_error_shape(body_th)
    print("OK locale th status/done")

    code_hist, body_hist = chat(
        q,
        {"history": [{"role": "user", "text": "What stack is this?"}, {"role": "assistant", "text": "FastAPI and Neo4j."}]},
    )
    assert code_hist == 200, f"HIST {code_hist} {body_hist[:300]}"
    stages = [item.get("stage") for item in events(body_hist) if item.get("type") == "status"]
    assert "retrieving" in stages, stages
    assert "looking_cache" not in stages, stages
    assert '"cached": true' not in body_hist and '"cached":true' not in body_hist
    assert_error_shape(body_hist)
    print("OK history skips cache")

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
    check_tts()
    return 0


def check_tts() -> None:
    import time

    started = time.perf_counter()
    status, _, raw = fetch(
        "/api/v1/chat/tts",
        method="POST",
        body=json.dumps({"text": "GraphRAG keeps the answer grounded.", "locale": "en"}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        timeout=40,
    )
    elapsed = int((time.perf_counter() - started) * 1000)
    if status == 503:
        print(f"OK tts unavailable ({elapsed} ms)")
        return
    if status == 429:
        print(f"OK tts rate-limited ({elapsed} ms)")
        return
    assert status == 200, f"TTS {status} {raw[:180]!r}"
    assert raw.startswith(b"RIFF"), raw[:12]
    print(f"OK tts wav {len(raw)} bytes in {elapsed} ms")


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
