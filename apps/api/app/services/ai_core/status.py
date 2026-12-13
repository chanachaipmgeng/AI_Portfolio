"""Public, cached health snapshot of the shared ai-core-service.

Order of probes when ``AI_CORE_MGMT_URL`` is set:

1. ``GET {mgmt}/v1/mgmt/status`` — the BFF's own parallel /health + /ready of every
   upstream. It needs a service key, so a scoped project key usually gets 401.
2. Fallback: ``GET {mgmt}/health`` (no auth) plus ``GET {mgmt}/v1/core/{process}/health``
   with our project key. 401/403 means the process is up but outside our scopes.

With only an explicit ``AI_CORE_URL`` the gateway ``/health`` is probed directly.
URLs, keys, and upstream error text never reach the response.
"""

from __future__ import annotations

import asyncio
import time
from datetime import UTC, datetime

import httpx

from app.core.settings import get_settings
from app.schemas.ecosystem import AiCoreProcessStatus, AiCoreStatusResponse
from app.services.ai_core.flags import ai_core_enabled
from app.services.ai_core.urls import ai_core_api_key

CACHE_TTL_SECONDS = 30.0
PROBE_TIMEOUT_SECONDS = 3.0
UPSTREAMS = ("gateway", "face", "vision", "registry")
ROUTED_CALLS = ["embeddings", "stt", "tts", "llm-stream"]

_cache: tuple[float, AiCoreStatusResponse] | None = None
_lock = asyncio.Lock()


def reset_ai_core_status_cache() -> None:
    global _cache
    _cache = None


def _now_iso() -> str:
    return datetime.now(UTC).isoformat()


async def _probe(
    client: httpx.AsyncClient, pid: str, url: str, headers: dict[str, str] | None = None
) -> AiCoreProcessStatus:
    started = time.perf_counter()
    try:
        res = await client.get(url, headers=headers)
    except httpx.HTTPError:
        return AiCoreProcessStatus(id=pid, state="down")
    ms = int((time.perf_counter() - started) * 1000)
    if res.is_success:
        return AiCoreProcessStatus(id=pid, state="up", latencyMs=ms)
    if res.status_code in (401, 403):
        return AiCoreProcessStatus(id=pid, state="no-access", latencyMs=ms)
    return AiCoreProcessStatus(id=pid, state="down", latencyMs=ms)


async def _mgmt_snapshot(client: httpx.AsyncClient, mgmt: str, key: str) -> list[AiCoreProcessStatus]:
    headers = {"X-API-Key": key}
    try:
        res = await client.get(f"{mgmt}/v1/mgmt/status", headers=headers)
        if res.is_success:
            body = res.json()
            out = [AiCoreProcessStatus(id="mgmt", state="up")]
            for item in body.get("processes") or []:
                pid = str(item.get("id") or "").strip()
                if not pid:
                    continue
                latency = item.get("latencyMs")
                out.append(
                    AiCoreProcessStatus(
                        id=pid,
                        state="up" if item.get("ok") else "down",
                        latencyMs=int(latency) if isinstance(latency, (int, float)) else None,
                    )
                )
            return out
    except (httpx.HTTPError, ValueError):
        pass

    probes = [_probe(client, "mgmt", f"{mgmt}/health")]
    probes += [_probe(client, pid, f"{mgmt}/v1/core/{pid}/health", headers) for pid in UPSTREAMS]
    return list(await asyncio.gather(*probes))


async def _collect() -> AiCoreStatusResponse:
    settings = get_settings()
    mgmt = settings.ai_core_mgmt_url.strip().rstrip("/")
    explicit = settings.ai_core_url.strip().rstrip("/")
    key = ai_core_api_key()

    if not ai_core_enabled():
        return AiCoreStatusResponse(enabled=False, mode="off", ok=False, checkedAt=_now_iso())

    async with httpx.AsyncClient(timeout=httpx.Timeout(PROBE_TIMEOUT_SECONDS)) as client:
        if mgmt and not explicit:
            mode = "mgmt"
            processes = await _mgmt_snapshot(client, mgmt, key)
        else:
            mode = "gateway"
            processes = [await _probe(client, "gateway", f"{explicit}/health", {"X-API-Key": key})]

    gateway = next((p for p in processes if p.id == "gateway"), None)
    ok = gateway is not None and gateway.state == "up"
    return AiCoreStatusResponse(
        enabled=True,
        mode=mode,
        ok=ok,
        checkedAt=_now_iso(),
        processes=processes,
        routed=ROUTED_CALLS,
    )


async def get_ai_core_status() -> AiCoreStatusResponse:
    """Snapshot cached for ``CACHE_TTL_SECONDS`` so a public page cannot hammer the BFF quota."""
    global _cache
    now = time.monotonic()
    if _cache and now - _cache[0] < CACHE_TTL_SECONDS:
        return _cache[1]
    async with _lock:
        if _cache and time.monotonic() - _cache[0] < CACHE_TTL_SECONDS:
            return _cache[1]
        snapshot = await _collect()
        _cache = (time.monotonic(), snapshot)
        return snapshot
