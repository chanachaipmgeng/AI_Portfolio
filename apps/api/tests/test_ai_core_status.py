"""Public ai-core status snapshot: modes, scope fallback, and no URL leakage."""

from __future__ import annotations

import httpx
import pytest

from app.core.settings import get_settings
from app.services.ai_core import status as status_mod


@pytest.fixture(autouse=True)
def _clean(monkeypatch: pytest.MonkeyPatch):
    for name in ("AI_CORE_URL", "AI_CORE_MGMT_URL", "AI_CORE_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    get_settings.cache_clear()
    status_mod.reset_ai_core_status_cache()
    yield
    get_settings.cache_clear()
    status_mod.reset_ai_core_status_cache()


def _patch_transport(monkeypatch: pytest.MonkeyPatch, handler) -> list[str]:
    seen: list[str] = []
    real = httpx.AsyncClient

    def factory(*args, **kwargs):
        def wrapped(request: httpx.Request) -> httpx.Response:
            seen.append(str(request.url))
            return handler(request)

        kwargs["transport"] = httpx.MockTransport(wrapped)
        return real(*args, **kwargs)

    monkeypatch.setattr(status_mod.httpx, "AsyncClient", factory)
    return seen


@pytest.mark.asyncio
async def test_off_when_not_configured() -> None:
    snap = await status_mod.get_ai_core_status()
    assert snap.enabled is False
    assert snap.mode == "off"
    assert snap.processes == []


@pytest.mark.asyncio
async def test_mgmt_status_used_when_key_allowed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_MGMT_URL", "http://core:8093")
    monkeypatch.setenv("AI_CORE_API_KEY", "k")
    get_settings.cache_clear()

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["X-API-Key"] == "k"
        return httpx.Response(
            200,
            json={
                "ok": True,
                "processes": [
                    {"id": "gateway", "baseUrl": "http://secret:8088", "ok": True, "latencyMs": 4},
                    {"id": "face", "baseUrl": "http://secret:8089", "ok": False, "error": "boom"},
                ],
            },
        )

    _patch_transport(monkeypatch, handler)
    snap = await status_mod.get_ai_core_status()
    assert snap.mode == "mgmt" and snap.ok is True
    states = {p.id: p.state for p in snap.processes}
    assert states == {"mgmt": "up", "gateway": "up", "face": "down"}
    dumped = snap.model_dump_json()
    assert "secret" not in dumped and "boom" not in dumped


@pytest.mark.asyncio
async def test_scoped_key_falls_back_to_proxy_probes(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_MGMT_URL", "http://core:8093/")
    monkeypatch.setenv("AI_CORE_API_KEY", "k")
    get_settings.cache_clear()

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == "/v1/mgmt/status":
            return httpx.Response(401)
        if path in ("/health", "/v1/core/gateway/health"):
            return httpx.Response(200, json={"status": "ok"})
        if path == "/v1/core/face/health":
            return httpx.Response(403)
        return httpx.Response(502)

    seen = _patch_transport(monkeypatch, handler)
    snap = await status_mod.get_ai_core_status()
    states = {p.id: p.state for p in snap.processes}
    assert states == {
        "mgmt": "up",
        "gateway": "up",
        "face": "no-access",
        "vision": "down",
        "registry": "down",
    }
    assert snap.ok is True
    assert snap.routed == status_mod.ROUTED_CALLS

    # Second call inside the TTL is served from cache.
    count = len(seen)
    await status_mod.get_ai_core_status()
    assert len(seen) == count


@pytest.mark.asyncio
async def test_unreachable_core_reports_down(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_URL", "http://core:8088")
    monkeypatch.setenv("AI_CORE_API_KEY", "k")
    get_settings.cache_clear()

    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("nope", request=request)

    _patch_transport(monkeypatch, handler)
    snap = await status_mod.get_ai_core_status()
    assert snap.mode == "gateway"
    assert snap.ok is False
    assert [p.state for p in snap.processes] == ["down"]
