import asyncio

from app.services import gemini_models
from app.services.gemini_models import (
    GEMINI_LIGHT_FALLBACKS,
    GEMINI_MODEL_FALLBACKS,
    cooling_models,
    gemini_complete,
    gemini_light_cascade,
    gemini_model_cascade,
    gemini_stt_cascade,
    gemini_text,
    generation_config,
    mark_unavailable,
    without_thinking,
)


class _Settings:
    google_api_key = "test-key"
    gemini_model = "gemini-3.6-flash"
    gemini_light_model = "gemini-3.5-flash-lite"
    gemini_stt_model = "gemini-3.5-transcribe"


class _Response:
    def __init__(self, status: int, payload: dict | None = None) -> None:
        self.status_code = status
        self._payload = payload or {}

    def json(self) -> dict:
        return self._payload


class _Client:
    def __init__(self, statuses: list[int]) -> None:
        self.statuses = list(statuses)
        self.calls: list[tuple[str, dict]] = []

    async def post(self, url: str, **kwargs: object) -> _Response:
        self.calls.append((url, kwargs["json"]))  # type: ignore[index]
        status = self.statuses.pop(0)
        if status == 200:
            return _Response(200, {"candidates": [{"content": {"parts": [{"text": "ok"}]}}]})
        return _Response(status)


def test_generation_config_carries_minimal_thinking_and_overrides() -> None:
    config = generation_config(temperature=0.2, maxOutputTokens=1200)
    assert config["thinkingConfig"] == {"thinkingLevel": "minimal"}
    assert config["temperature"] == 0.2
    assert config["maxOutputTokens"] == 1200


def test_without_thinking_strips_only_thinking_config() -> None:
    body = {"contents": [], "generationConfig": generation_config(temperature=0.1)}
    plain = without_thinking(body)
    assert plain is not None
    assert "thinkingConfig" not in plain["generationConfig"]
    assert plain["generationConfig"]["temperature"] == 0.1
    # original untouched; second strip has nothing to do
    assert "thinkingConfig" in body["generationConfig"]
    assert without_thinking(plain) is None


def test_gemini_text_skips_thought_parts() -> None:
    data = {
        "candidates": [
            {"content": {"parts": [{"text": "hidden", "thought": True}, {"text": "shown"}]}}
        ]
    }
    assert gemini_text(data) == "shown"


def test_answer_cascade_is_flash_only_with_slow_model_last(monkeypatch) -> None:
    monkeypatch.setattr(gemini_models, "get_settings", lambda: _Settings())
    order = gemini_model_cascade()
    assert order[0] == "gemini-3.6-flash"
    assert order[-1] == "gemini-3.5-flash"
    assert len(order) == len(set(order))
    for name in order:
        assert "pro" not in name
        assert "2.5" not in name
        assert name != "gemini-flash-latest"


def test_light_cascade_leads_with_lite_and_is_disjoint_head(monkeypatch) -> None:
    monkeypatch.setattr(gemini_models, "get_settings", lambda: _Settings())
    order = gemini_light_cascade()
    assert order[0] == "gemini-3.5-flash-lite"
    assert GEMINI_LIGHT_FALLBACKS[0] != GEMINI_MODEL_FALLBACKS[0]
    assert len(order) == len(set(order))


def test_gemini_complete_uses_light_cascade_and_thinking(monkeypatch) -> None:
    client = _Client([200])
    monkeypatch.setattr(gemini_models, "get_settings", lambda: _Settings())
    monkeypatch.setattr(gemini_models, "get_http_client", lambda: client)

    text = asyncio.run(gemini_complete("rewrite this"))

    assert text == "ok"
    url, body = client.calls[0]
    assert "gemini-3.5-flash-lite:" in url
    assert body["generationConfig"]["thinkingConfig"] == {"thinkingLevel": "minimal"}


def test_gemini_complete_retries_same_model_without_thinking_on_400(monkeypatch) -> None:
    client = _Client([400, 200])
    monkeypatch.setattr(gemini_models, "get_settings", lambda: _Settings())
    monkeypatch.setattr(gemini_models, "get_http_client", lambda: client)

    text = asyncio.run(gemini_complete("rewrite this"))

    assert text == "ok"
    assert len(client.calls) == 2
    assert client.calls[0][0] == client.calls[1][0]
    assert "thinkingConfig" in client.calls[0][1]["generationConfig"]
    assert "thinkingConfig" not in client.calls[1][1]["generationConfig"]


def test_gemini_complete_cascades_on_429_and_cools_that_model(monkeypatch) -> None:
    client = _Client([429, 200])
    monkeypatch.setattr(gemini_models, "get_settings", lambda: _Settings())
    monkeypatch.setattr(gemini_models, "get_http_client", lambda: client)

    text = asyncio.run(gemini_complete("rewrite this"))

    assert text == "ok"
    assert "gemini-3.5-flash-lite:" in client.calls[0][0]
    assert "gemini-flash-lite-latest:" in client.calls[1][0]
    assert cooling_models() == {"gemini-3.5-flash-lite"}
    # the next side call starts on the healthy model, no 429 round trip
    assert gemini_light_cascade()[0] == "gemini-flash-lite-latest"


def test_cooling_model_moves_to_back_not_out(monkeypatch) -> None:
    monkeypatch.setattr(gemini_models, "get_settings", lambda: _Settings())
    mark_unavailable("gemini-3.6-flash", 60, reason="test")

    order = gemini_model_cascade()

    assert order[0] == "gemini-3-flash-preview"
    assert order[-1] == "gemini-3.6-flash"
    assert set(order) == set(gemini_models._ordered("gemini-3.6-flash", GEMINI_MODEL_FALLBACKS))


def test_cooldown_expires(monkeypatch) -> None:
    monkeypatch.setattr(gemini_models, "get_settings", lambda: _Settings())
    clock = {"now": 1000.0}
    monkeypatch.setattr(gemini_models.time, "monotonic", lambda: clock["now"])
    mark_unavailable("gemini-3.5-transcribe", 60, reason="test")

    assert gemini_stt_cascade()[0] == "gemini-3.5-flash"
    clock["now"] += 61
    assert gemini_stt_cascade()[0] == "gemini-3.5-transcribe"
    assert cooling_models() == set()


def test_mark_unavailable_ignores_blank_and_nonpositive() -> None:
    mark_unavailable("", 60)
    mark_unavailable("gemini-3.6-flash", 0)
    assert cooling_models() == set()
