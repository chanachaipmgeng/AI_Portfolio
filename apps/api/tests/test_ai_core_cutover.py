"""AI core cutover flag-on paths (mocked gateway)."""

from __future__ import annotations

import asyncio
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.core.settings import get_settings
from app.services.ai_core.client import reset_ai_core_client
from app.services.ai_core.flags import ai_core_enabled
from app.services.embeddings.service import embed_texts
from app.services.gemini_models import gemini_complete


@pytest.fixture(autouse=True)
def _clear_settings_and_client():
    get_settings.cache_clear()
    reset_ai_core_client()
    yield
    get_settings.cache_clear()
    reset_ai_core_client()


def test_ai_core_disabled_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AI_CORE_URL", raising=False)
    monkeypatch.delenv("AI_CORE_MGMT_URL", raising=False)
    monkeypatch.delenv("AI_CORE_API_KEY", raising=False)
    get_settings.cache_clear()
    assert ai_core_enabled() is False


def test_ai_core_requires_both(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_URL", "http://127.0.0.1:8088")
    monkeypatch.delenv("AI_CORE_MGMT_URL", raising=False)
    monkeypatch.delenv("AI_CORE_API_KEY", raising=False)
    get_settings.cache_clear()
    assert ai_core_enabled() is False

    monkeypatch.setenv("AI_CORE_API_KEY", "dev-key")
    get_settings.cache_clear()
    assert ai_core_enabled() is True


def test_embed_via_core(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_URL", "http://127.0.0.1:8088")
    monkeypatch.setenv("AI_CORE_API_KEY", "dev-key")
    monkeypatch.setenv("EMBEDDING_PROVIDER", "google")
    get_settings.cache_clear()

    fake = MagicMock()
    fake.embed = AsyncMock(
        return_value={
            "vectors": [[0.1] * 768],
            "dims": 768,
            "model": "gemini-embedding-001",
            "provider": "google",
        }
    )
    monkeypatch.setattr("app.services.ai_core.client.get_ai_core_client", lambda: fake)

    vectors = asyncio.run(embed_texts(["hello"], task_type="RETRIEVAL_QUERY"))
    assert len(vectors) == 1
    assert len(vectors[0]) == 768
    fake.embed.assert_awaited_once()


def test_embed_via_core_refuses_local_when_google(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_URL", "http://127.0.0.1:8088")
    monkeypatch.setenv("AI_CORE_API_KEY", "dev-key")
    monkeypatch.setenv("EMBEDDING_PROVIDER", "google")
    monkeypatch.setenv("GOOGLE_API_KEY", "")
    get_settings.cache_clear()

    fake = MagicMock()
    fake.embed = AsyncMock(
        return_value={
            "vectors": [[0.1] * 64],
            "dims": 64,
            "model": "local-hash-64",
            "provider": "local",
        }
    )
    monkeypatch.setattr("app.services.ai_core.client.get_ai_core_client", lambda: fake)

    with pytest.raises(RuntimeError, match="refusing local"):
        asyncio.run(embed_texts(["hello"]))


@pytest.mark.asyncio
async def test_stt_tts_via_core_client_shape(monkeypatch: pytest.MonkeyPatch) -> None:
    import httpx

    from app.services.ai_core.client import AsyncAiCoreClient

    stt_transport = httpx.MockTransport(
        lambda request: httpx.Response(200, json={"text": "hi", "provider": "gemini"})
    )
    client = AsyncAiCoreClient("http://example.invalid", "dev-key")
    await client.aclose()
    client._client = httpx.AsyncClient(transport=stt_transport, headers={"X-API-Key": "dev-key"})
    data = await client.stt(b"abc", filename="a.webm")
    assert data["text"] == "hi"
    await client.aclose()

    tts_transport = httpx.MockTransport(
        lambda request: httpx.Response(
            200,
            content=b"RIFFDATA",
            headers={"content-type": "audio/wav", "X-TTS-Provider": "gemini"},
        )
    )
    client = AsyncAiCoreClient("http://example.invalid", "dev-key")
    await client.aclose()
    client._client = httpx.AsyncClient(transport=tts_transport, headers={"X-API-Key": "dev-key"})
    audio, mime, provider = await client.tts("Hello", locale="en", provider="gemini")
    assert audio == b"RIFFDATA"
    assert provider == "gemini"
    assert "audio" in mime
    await client.aclose()


def test_gemini_complete_via_core(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_URL", "http://127.0.0.1:8088")
    monkeypatch.setenv("AI_CORE_API_KEY", "dev-key")
    get_settings.cache_clear()

    fake = MagicMock()
    fake.generate = AsyncMock(return_value={"text": "rewritten", "model": "lite", "provider": "gemini"})
    monkeypatch.setattr("app.services.ai_core.client.get_ai_core_client", lambda: fake)

    text = asyncio.run(gemini_complete("rewrite this"))
    assert text == "rewritten"
    fake.generate.assert_awaited_once()


@pytest.mark.asyncio
async def test_stream_gemini_via_core(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_URL", "http://127.0.0.1:8088")
    monkeypatch.setenv("AI_CORE_API_KEY", "dev-key")
    get_settings.cache_clear()

    async def fake_stream(*_args: Any, **_kwargs: Any):
        yield {"event": "token", "data": {"text": "Hello "}}
        yield {"event": "token", "data": {"text": "world"}}
        yield {"event": "done", "data": {"model": "gemini-3.6-flash", "provider": "gemini"}}

    fake = MagicMock()
    fake.stream = fake_stream
    monkeypatch.setattr("app.services.ai_core.client.get_ai_core_client", lambda: fake)
    monkeypatch.setattr(
        "app.services.rag.generator.suggest_followups",
        AsyncMock(return_value=["More?"]),
    )

    from app.services.rag.generator import _stream_gemini_via_core
    from app.services.rag.hybrid import RetrievalHit

    hit = RetrievalHit(
        id="p1",
        label="Demo",
        kind="Project",
        text="A demo project",
        score=1.0,
        channel="dense",
    )
    events = [
        e
        async for e in _stream_gemini_via_core(
            "What is Demo?",
            [hit],
            "gemini-3.6-flash",
            "en",
            None,
        )
    ]
    tokens = [e["text"] for e in events if e.get("type") == "token"]
    assert "".join(tokens) == "Hello world"
    assert any(e.get("type") == "done" for e in events)
    assert any(e.get("type") == "suggestions" for e in events)


def _core_without_google(monkeypatch: pytest.MonkeyPatch) -> MagicMock:
    """Core answers with local-hash embeddings and a 503 for text, like an unkeyed gateway."""
    monkeypatch.setenv("AI_CORE_URL", "http://127.0.0.1:8088")
    monkeypatch.setenv("AI_CORE_API_KEY", "dev-key")
    monkeypatch.setenv("EMBEDDING_PROVIDER", "google")
    monkeypatch.setenv("GOOGLE_API_KEY", "local-key")
    get_settings.cache_clear()

    async def failing_stream(*_args: Any, **_kwargs: Any):
        yield {"event": "error", "data": {"code": "unconfigured"}}

    fake = MagicMock()
    fake.embed = AsyncMock(
        return_value={"vectors": [[0.1] * 64], "dims": 64, "model": "local-hash-64", "provider": "local"}
    )
    fake.generate = AsyncMock(side_effect=RuntimeError("503 unconfigured"))
    fake.stream = failing_stream
    monkeypatch.setattr("app.services.ai_core.client.get_ai_core_client", lambda: fake)
    return fake


def test_ai_core_direct_fallback_defaults_off(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_URL", "http://127.0.0.1:8088")
    monkeypatch.setenv("AI_CORE_API_KEY", "dev-key")
    monkeypatch.delenv("AI_CORE_DIRECT_FALLBACK", raising=False)
    get_settings.cache_clear()
    from app.services.ai_core.flags import ai_core_direct_fallback

    assert ai_core_direct_fallback() is False


def test_embed_falls_back_to_direct_google(monkeypatch: pytest.MonkeyPatch) -> None:
    _core_without_google(monkeypatch)
    monkeypatch.setenv("AI_CORE_DIRECT_FALLBACK", "true")
    get_settings.cache_clear()
    direct = AsyncMock(return_value=[[0.2] * 768])
    monkeypatch.setattr("app.services.embeddings.service._embed_google", direct)

    vectors = asyncio.run(embed_texts(["hello"]))
    assert len(vectors[0]) == 768
    direct.assert_awaited_once()


def test_embed_fallback_can_be_disabled(monkeypatch: pytest.MonkeyPatch) -> None:
    _core_without_google(monkeypatch)
    monkeypatch.setenv("AI_CORE_DIRECT_FALLBACK", "false")
    get_settings.cache_clear()
    direct = AsyncMock(return_value=[[0.2] * 768])
    monkeypatch.setattr("app.services.embeddings.service._embed_google", direct)

    with pytest.raises(RuntimeError, match="refusing local"):
        asyncio.run(embed_texts(["hello"]))
    direct.assert_not_awaited()


@pytest.mark.asyncio
async def test_stream_falls_back_to_direct_gemini(monkeypatch: pytest.MonkeyPatch) -> None:
    _core_without_google(monkeypatch)
    monkeypatch.setenv("AI_CORE_DIRECT_FALLBACK", "true")
    get_settings.cache_clear()

    from app.services.rag import generator
    from app.services.rag.hybrid import RetrievalHit

    calls: list[str] = []

    # Direct path: one model candidate whose stream yields a token and finishes.
    class _Resp:
        status_code = 200

        def raise_for_status(self) -> None:
            return None

        async def aiter_lines(self):
            yield 'data: {"candidates":[{"content":{"parts":[{"text":"direct answer"}]}}]}'

    class _Ctx:
        async def __aenter__(self):
            return _Resp()

        async def __aexit__(self, *_exc: Any) -> None:
            return None

    class _Client:
        def stream(self, *_args: Any, **_kwargs: Any) -> _Ctx:
            calls.append("direct")
            return _Ctx()

    monkeypatch.setattr(generator, "get_http_client", lambda: _Client())
    monkeypatch.setattr(generator, "gemini_model_cascade", lambda model: [model])
    monkeypatch.setattr(generator, "suggest_followups", AsyncMock(return_value=[]))

    hit = RetrievalHit(id="p1", label="Demo", kind="Project", text="A demo project", score=1.0, channel="dense")
    events = [
        e
        async for e in generator._stream_gemini(
            "What is Demo?", [hit], "local-key", "gemini-3.6-flash", "en", None
        )
    ]
    assert "direct" in calls
    assert not any(e.get("type") == "core_unavailable" for e in events)
    tokens = "".join(e["text"] for e in events if e.get("type") == "token")
    assert "direct answer" in tokens


@pytest.mark.asyncio
async def test_suggest_followups_via_core(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_URL", "http://127.0.0.1:8088")
    monkeypatch.setenv("AI_CORE_API_KEY", "dev-key")
    monkeypatch.setenv("GOOGLE_API_KEY", "")
    get_settings.cache_clear()

    fake = MagicMock()
    fake.generate = AsyncMock(
        return_value={
            "text": '["What architecture trade-offs matter most?", "Where was Angular applied?", "How is GraphRAG retrieved?"]',
            "model": "lite",
            "provider": "gemini",
        }
    )
    monkeypatch.setattr("app.services.ai_core.client.get_ai_core_client", lambda: fake)

    from app.services.rag.generator import suggest_followups
    from app.services.rag.hybrid import RetrievalHit

    hit = RetrievalHit(id="p1", label="Demo", kind="Project", text="A demo", score=1.0, channel="dense")
    items = await suggest_followups("What is Demo?", "Demo is a project.", [hit], "en")
    assert len(items) == 3
    fake.generate.assert_awaited()


@pytest.mark.asyncio
async def test_rerank_runs_when_only_ai_core_is_configured(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AI_CORE_URL", "http://127.0.0.1:8088")
    monkeypatch.setenv("AI_CORE_API_KEY", "dev-key")
    monkeypatch.setenv("GOOGLE_API_KEY", "")
    monkeypatch.setenv("RAG_RERANK", "1")
    get_settings.cache_clear()

    from app.services.rag.hybrid import RetrievalHit, rerank_hits

    hits = [
        RetrievalHit(id="a", label="A", kind="Project", text="alpha", score=0.9, channel="dense"),
        RetrievalHit(id="b", label="B", kind="Project", text="beta", score=0.8, channel="dense"),
    ]
    monkeypatch.setattr(
        "app.services.gemini_models.gemini_complete",
        AsyncMock(return_value='["b", "a"]'),
    )
    ordered = await rerank_hits("query", hits)
    assert [hit.id for hit in ordered] == ["b", "a"]


def test_gemini_complete_falls_back_to_direct(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = _core_without_google(monkeypatch)
    monkeypatch.setenv("AI_CORE_DIRECT_FALLBACK", "true")
    get_settings.cache_clear()

    class _Resp:
        status_code = 200

        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict[str, Any]:
            return {"candidates": [{"content": {"parts": [{"text": "direct"}]}}]}

    class _Client:
        async def post(self, *_args: Any, **_kwargs: Any) -> _Resp:
            return _Resp()

    monkeypatch.setattr("app.services.gemini_models.get_http_client", lambda: _Client())
    text = asyncio.run(gemini_complete("rewrite this"))
    assert text == "direct"
    fake.generate.assert_awaited_once()
