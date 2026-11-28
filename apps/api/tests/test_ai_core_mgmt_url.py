"""AI_CORE_MGMT_URL resolves gateway base when AI_CORE_URL is empty."""

from __future__ import annotations

import pytest

from app.core.settings import get_settings
from app.services.ai_core.client import get_ai_core_client, reset_ai_core_client
from app.services.ai_core.flags import ai_core_enabled, ai_core_mgmt_enabled
from app.services.ai_core.urls import resolve_ai_core_process_url


@pytest.fixture(autouse=True)
def _clear_settings_and_client(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("AI_CORE_URL", raising=False)
    monkeypatch.delenv("AI_CORE_MGMT_URL", raising=False)
    monkeypatch.delenv("AI_CORE_API_KEY", raising=False)
    get_settings.cache_clear()
    reset_ai_core_client()
    yield
    get_settings.cache_clear()
    reset_ai_core_client()


def test_mgmt_disabled_by_default() -> None:
    assert ai_core_mgmt_enabled() is False
    assert resolve_ai_core_process_url("gateway") == ""
    assert ai_core_enabled() is False


def test_mgmt_derives_gateway_url(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_MGMT_URL", "http://127.0.0.1:8093")
    monkeypatch.setenv("AI_CORE_API_KEY", "dev-key")
    get_settings.cache_clear()
    assert ai_core_mgmt_enabled() is True
    assert resolve_ai_core_process_url("gateway") == "http://127.0.0.1:8093/v1/core/gateway"
    assert ai_core_enabled() is True


def test_explicit_url_wins_over_mgmt(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_MGMT_URL", "http://127.0.0.1:8093")
    monkeypatch.setenv("AI_CORE_URL", "http://127.0.0.1:8088")
    monkeypatch.setenv("AI_CORE_API_KEY", "dev-key")
    get_settings.cache_clear()
    assert resolve_ai_core_process_url("gateway") == "http://127.0.0.1:8088"
    assert ai_core_enabled() is True


def test_mgmt_requires_api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_MGMT_URL", "http://127.0.0.1:8093")
    get_settings.cache_clear()
    assert ai_core_mgmt_enabled() is False
    assert resolve_ai_core_process_url("gateway").endswith("/v1/core/gateway")
    assert ai_core_enabled() is False


def test_get_client_uses_mgmt_base(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_MGMT_URL", "http://127.0.0.1:8093/")
    monkeypatch.setenv("AI_CORE_API_KEY", "dev-key")
    get_settings.cache_clear()
    reset_ai_core_client()
    client = get_ai_core_client()
    assert client.base_url == "http://127.0.0.1:8093/v1/core/gateway"
