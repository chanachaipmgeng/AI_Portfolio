#!/usr/bin/env python3
"""Verify Phase 7 hardening: security headers, cache, chat rate limit."""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request

BASE = os.environ.get("BASE_URL", "http://localhost:18080").rstrip("/")


def fetch(path: str, method: str = "GET", body: bytes | None = None, headers: dict | None = None):
    req = urllib.request.Request(
        f"{BASE}{path}",
        data=body,
        method=method,
        headers=headers or {},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, dict(resp.headers), resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, dict(exc.headers), exc.read()


def require_header(headers: dict, name: str, expected_substr: str | None = None) -> None:
    # urllib may fold duplicate headers with commas
    keys = {k.lower(): v for k, v in headers.items()}
    value = keys.get(name.lower())
    if not value:
        raise AssertionError(f"Missing header {name}")
    if expected_substr and expected_substr not in value:
        raise AssertionError(f"Header {name}={value!r} missing {expected_substr!r}")


def main() -> int:
    print(f"Checking {BASE}")

    status, headers, body = fetch("/")
    assert status == 200, status
    for name, expected in [
        ("Cross-Origin-Opener-Policy", "same-origin"),
        ("Cross-Origin-Embedder-Policy", "credentialless"),
        ("X-Content-Type-Options", "nosniff"),
        ("X-Frame-Options", "SAMEORIGIN"),
        ("Referrer-Policy", "strict-origin-when-cross-origin"),
    ]:
        require_header(headers, name, expected)
    print("OK headers on /")

    status, headers, _ = fetch("/api/v1/health")
    assert status == 200, status
    require_header(headers, "X-Request-ID")
    print("OK X-Request-ID on health")

    status, headers, _ = fetch("/models/yolov8n.onnx", method="HEAD")
    assert status == 200, status
    require_header(headers, "Cache-Control", "max-age")
    require_header(headers, "Cross-Origin-Embedder-Policy", "credentialless")
    print("OK model cache + isolation headers")

    # Burn chat limit (Nginx + Redis). Accept either success stream or 429.
    got_429 = False
    for i in range(8):
        payload = json.dumps({"question": f"hardening probe {i}"}).encode()
        status, headers, _ = fetch(
            "/api/v1/chat/stream",
            method="POST",
            body=payload,
            headers={"Content-Type": "application/json"},
        )
        print(f"  chat attempt {i + 1}: {status}")
        if status == 429:
            got_429 = True
            break
        if status not in (200, 429):
            raise AssertionError(f"Unexpected chat status {status}")
    assert got_429, "Expected chat rate limit 429 within 8 requests"
    print("OK chat rate limit returns 429")

    print("All hardening checks passed.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
