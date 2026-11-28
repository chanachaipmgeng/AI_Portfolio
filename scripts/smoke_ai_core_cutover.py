#!/usr/bin/env python3
"""Smoke AI_CORE cutover against a running ai-core-service (or skip if unset).

Usage:
  AI_CORE_URL=http://127.0.0.1:8088 AI_CORE_API_KEY=dev-key \\
    python scripts/smoke_ai_core_cutover.py
  # or via management BFF:
  AI_CORE_MGMT_URL=http://127.0.0.1:8093 AI_CORE_API_KEY=dev-key \\
    python scripts/smoke_ai_core_cutover.py

Exits 0 when:
  - AI_CORE_* unresolved (skipped with message), or
  - core /health OK and Portfolio embed_texts + gemini_complete succeed via core
    (gemini_complete may return None without a live GOOGLE_API_KEY on core — that is OK).
"""

from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API = ROOT / "apps" / "api"
sys.path.insert(0, str(API))


async def main() -> int:
    url = (os.environ.get("AI_CORE_URL") or "").strip()
    mgmt = (os.environ.get("AI_CORE_MGMT_URL") or "").strip()
    key = (os.environ.get("AI_CORE_API_KEY") or "").strip()
    if not key or (not url and not mgmt):
        print(
            "smoke_ai_core_cutover: SKIP "
            "(need AI_CORE_API_KEY and AI_CORE_URL or AI_CORE_MGMT_URL)"
        )
        return 0

    if url:
        os.environ["AI_CORE_URL"] = url
    if mgmt:
        os.environ["AI_CORE_MGMT_URL"] = mgmt
    os.environ["AI_CORE_API_KEY"] = key
    # Prefer local embeddings on core when no Google key — still exercises the flag path.
    os.environ.setdefault("EMBEDDING_PROVIDER", "auto")

    from app.core.settings import get_settings
    from app.services.ai_core.client import get_ai_core_client, reset_ai_core_client
    from app.services.ai_core.flags import ai_core_enabled
    from app.services.embeddings.service import embed_texts
    from app.services.gemini_models import gemini_complete

    get_settings.cache_clear()
    reset_ai_core_client()
    assert ai_core_enabled(), "expected ai_core_enabled() after env set"

    client = get_ai_core_client()
    # Direct gateway exposes /health; mgmt-proxied base may 404 — probe root then gateway.
    health = await client._client.get(f"{client.base_url}/health")
    if health.status_code == 404 and mgmt and not url:
        health = await client._client.get(f"{mgmt.rstrip('/')}/health")
    health.raise_for_status()
    print(f"core health ({client.base_url}): {health.json()}")

    vectors = await embed_texts(["ai core cutover smoke"], task_type="RETRIEVAL_QUERY")
    assert vectors and len(vectors[0]) in (64, 768), f"unexpected dims {len(vectors[0]) if vectors else 0}"
    print(f"embed via core: dims={len(vectors[0])}")

    text = await gemini_complete("Reply with exactly: ok", max_output_tokens=8, temperature=0.0)
    print(f"gemini_complete via core: {text!r}")

    print("smoke_ai_core_cutover: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
