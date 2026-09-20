#!/usr/bin/env python3
"""Verify Phase 7 hardening: security headers, cache, chat + auth rate limits."""

from __future__ import annotations

import json
import os
import sys
import uuid

from verify_lib import BASE, fetch


def require_header(headers: dict, name: str, expected_substr: str | None = None) -> None:
    keys = {k.lower(): v for k, v in headers.items()}
    value = keys.get(name.lower())
    if not value:
        raise AssertionError(f"Missing header {name}")
    if expected_substr and expected_substr not in value:
        raise AssertionError(f"Header {name}={value!r} missing {expected_substr!r}")


def main() -> int:
    print(f"Checking hardening at {BASE}")

    status, headers, _ = fetch("/")
    assert status == 200, status
    for name, expected in [
        ("Cross-Origin-Opener-Policy", "same-origin"),
        ("Cross-Origin-Embedder-Policy", "credentialless"),
        ("X-Content-Type-Options", "nosniff"),
        ("X-Frame-Options", "SAMEORIGIN"),
        ("Referrer-Policy", "strict-origin-when-cross-origin"),
        ("Permissions-Policy", "camera=(self)"),
        ("Permissions-Policy", "microphone=(self)"),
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

    status, headers, _ = fetch("/models/hand_landmarker.task", method="HEAD")
    assert status == 200, status
    require_header(headers, "Cache-Control", "max-age")
    print("OK hand landmarker .task cache headers")

    status, headers, _ = fetch("/mediapipe/vision_wasm_internal.wasm", method="HEAD")
    assert status == 200, status
    require_header(headers, "Content-Type", "wasm")
    print("OK MediaPipe wasm served")

    # ORT loads its glue via dynamic import(); a non-JS MIME type breaks every YOLO session.
    status, headers, _ = fetch("/ort/ort-wasm-simd-threaded.mjs", method="HEAD")
    assert status == 200, status
    require_header(headers, "Content-Type", "javascript")
    require_header(headers, "Cache-Control", "max-age")
    print("OK ORT .mjs served as JavaScript")

    got_429 = False
    for i in range(8):
        payload = json.dumps({"question": f"hardening probe {uuid.uuid4()} {i}"}).encode()
        status, _, _ = fetch(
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

    # Nginx auth_limit: 10/min burst 3 — burn with bad passwords
    email = os.environ.get("ADMIN_EMAIL", "admin@example.com")
    auth_429 = False
    for i in range(16):
        payload = json.dumps({"email": email, "password": f"wrong-{uuid.uuid4()}"}).encode()
        status, _, _ = fetch(
            "/api/v1/admin/auth/login",
            method="POST",
            body=payload,
            headers={"Content-Type": "application/json"},
        )
        print(f"  auth attempt {i + 1}: {status}")
        if status == 429:
            auth_429 = True
            break
        # 401 is expected for bad password before limit trips
        assert status in (401, 422, 429), status
    assert auth_429, "Expected auth_limit 429 within login burst"
    print("OK auth rate limit returns 429")

    # Soft api_limit probe (60r/m, burst 30) — rapid health GETs should trip 429
    api_429 = False
    for i in range(40):
        status, _, _ = fetch("/api/v1/health")
        if status == 429:
            api_429 = True
            print(f"  api_limit tripped at attempt {i + 1}")
            break
        assert status == 200, status
    assert api_429, "Expected api_limit 429 within rapid health probes"
    print("OK api_limit returns 429 under burst")

    print("All hardening checks passed.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
