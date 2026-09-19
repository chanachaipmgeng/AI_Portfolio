import asyncio

from app.services import gemini_models
from app.services.stt.gemini import GeminiSttError, transcribe_gemini


class _Settings:
    google_api_key = "test-key"
    gemini_model = "gemini-3.6-flash"
    gemini_stt_model = "gemini-3.5-transcribe"


def test_stt_cascade_leads_with_transcribe_then_audio_flash(monkeypatch) -> None:
    monkeypatch.setattr(gemini_models, "get_settings", lambda: _Settings())
    order = gemini_models.gemini_stt_cascade()
    assert order[:2] == ["gemini-3.5-transcribe", "gemini-3.5-flash"]
    assert len(order) == len(set(order))


def test_stt_cascade_honours_override_without_duplicates(monkeypatch) -> None:
    monkeypatch.setattr(gemini_models, "get_settings", lambda: _Settings())
    order = gemini_models.gemini_stt_cascade("gemini-3.5-flash")
    assert order[0] == "gemini-3.5-flash"
    assert order.count("gemini-3.5-flash") == 1
    assert "gemini-3.5-transcribe" in order


class _Response:
    def __init__(self, status: int, payload: dict | None = None) -> None:
        self.status_code = status
        self.text = ""
        self._payload = payload or {}

    def json(self) -> dict:
        return self._payload


class _Client:
    def __init__(self, statuses: list[int], text: str = "hello") -> None:
        self.statuses = list(statuses)
        self.text = text
        self.urls: list[str] = []

    async def post(self, url: str, **kwargs: object) -> _Response:
        self.urls.append(url)
        status = self.statuses.pop(0)
        if status == 200:
            return _Response(200, {"candidates": [{"content": {"parts": [{"text": self.text}]}}]})
        return _Response(status)


def test_silence_on_dedicated_transcriber_returns_empty_without_cascade(monkeypatch) -> None:
    client = _Client([200, 200], text="")
    monkeypatch.setattr("app.services.stt.gemini.get_settings", lambda: _Settings())
    monkeypatch.setattr(
        "app.services.stt.gemini._stt_models",
        lambda: ["gemini-3.5-transcribe", "gemini-3.5-flash"],
    )
    monkeypatch.setattr("app.services.stt.gemini.get_http_client", lambda: client)

    text = asyncio.run(
        transcribe_gemini(audio=b"abc", filename="a.webm", content_type="audio/webm", language="th")
    )

    assert text == ""
    assert len(client.urls) == 1


def test_empty_from_general_model_still_tries_next(monkeypatch) -> None:
    client = _Client([200, 200], text="")
    monkeypatch.setattr("app.services.stt.gemini.get_settings", lambda: _Settings())
    monkeypatch.setattr(
        "app.services.stt.gemini._stt_models",
        lambda: ["gemini-3.5-flash", "gemini-3.5-flash-lite"],
    )
    monkeypatch.setattr("app.services.stt.gemini.get_http_client", lambda: client)

    try:
        asyncio.run(
            transcribe_gemini(audio=b"abc", filename="a.webm", content_type="audio/webm", language="th")
        )
    except GeminiSttError as exc:
        assert exc.status == 502
    else:
        raise AssertionError("expected GeminiSttError")
    assert len(client.urls) == 2


def test_transcribe_gemini_skips_rate_limited_model(monkeypatch) -> None:
    client = _Client([429, 200])
    monkeypatch.setattr("app.services.stt.gemini.get_settings", lambda: _Settings())
    monkeypatch.setattr(
        "app.services.stt.gemini._stt_models",
        lambda: ["gemini-3.5-transcribe", "gemini-3.5-flash"],
    )
    monkeypatch.setattr("app.services.stt.gemini.get_http_client", lambda: client)

    text = asyncio.run(
        transcribe_gemini(audio=b"abc", filename="a.webm", content_type="audio/webm", language="en")
    )

    assert text == "hello"
    assert len(client.urls) == 2
    assert "gemini-3.5-flash:" in client.urls[1]


def test_transcribe_gemini_does_not_cascade_auth_errors(monkeypatch) -> None:
    client = _Client([401, 200])
    monkeypatch.setattr("app.services.stt.gemini.get_settings", lambda: _Settings())
    monkeypatch.setattr("app.services.stt.gemini._stt_models", lambda: ["gemini-3.5-transcribe", "other"])
    monkeypatch.setattr("app.services.stt.gemini.get_http_client", lambda: client)

    try:
        asyncio.run(
            transcribe_gemini(audio=b"abc", filename="a.webm", content_type="audio/webm", language="en")
        )
    except GeminiSttError as exc:
        assert exc.status == 401
    else:
        raise AssertionError("expected GeminiSttError")
    assert len(client.urls) == 1
