#!/usr/bin/env python3
"""Shared helpers for smoke verify scripts."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request

BASE = os.environ.get("BASE_URL", "http://localhost:18080").rstrip("/")


def fetch(
    path: str,
    method: str = "GET",
    body: bytes | None = None,
    headers: dict | None = None,
    timeout: int = 60,
):
    req = urllib.request.Request(
        f"{BASE}{path}",
        data=body,
        method=method,
        headers=headers or {},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, dict(resp.headers), resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, dict(exc.headers), exc.read()


def fetch_json(path: str, method: str = "GET", payload: dict | None = None, headers: dict | None = None):
    body = None
    hdrs = dict(headers or {})
    if payload is not None:
        body = json.dumps(payload).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
    status, resp_headers, raw = fetch(path, method=method, body=body, headers=hdrs)
    try:
        data = json.loads(raw.decode("utf-8")) if raw else None
    except json.JSONDecodeError:
        data = None
    return status, resp_headers, data, raw
