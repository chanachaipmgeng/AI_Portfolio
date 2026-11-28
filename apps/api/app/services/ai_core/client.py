"""Async HTTP client for ai-core-service Phase 1 APIs."""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from typing import Any, Literal

import httpx

logger = logging.getLogger(__name__)

_client: "AsyncAiCoreClient | None" = None


class AsyncAiCoreClient:
    def __init__(self, base_url: str, api_key: str, *, timeout: float = 60.0) -> None:
        self.base_url = base_url.rstrip("/")
        self._client = httpx.AsyncClient(
            timeout=httpx.Timeout(timeout, connect=10.0),
            headers={"X-API-Key": api_key},
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    async def generate(
        self,
        messages: list[dict[str, str]],
        *,
        system: str | None = None,
        mode: Literal["answer", "light"] = "answer",
        temperature: float = 0.2,
        max_output_tokens: int = 1024,
        model: str | None = None,
        timeout: float | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {
            "messages": messages,
            "mode": mode,
            "temperature": temperature,
            "maxOutputTokens": max_output_tokens,
        }
        if system:
            body["system"] = system
        if model:
            body["model"] = model
        kwargs: dict[str, Any] = {"json": body}
        if timeout is not None:
            kwargs["timeout"] = timeout
        resp = await self._client.post(f"{self.base_url}/v1/llm/generate", **kwargs)
        resp.raise_for_status()
        return resp.json()

    async def stream(
        self,
        messages: list[dict[str, str]],
        *,
        system: str | None = None,
        mode: Literal["answer", "light"] = "answer",
        temperature: float = 0.2,
        max_output_tokens: int = 1024,
        model: str | None = None,
    ) -> AsyncIterator[dict[str, Any]]:
        """Yield parsed SSE events: {event, data} where data is JSON object."""
        body: dict[str, Any] = {
            "messages": messages,
            "mode": mode,
            "temperature": temperature,
            "maxOutputTokens": max_output_tokens,
        }
        if system:
            body["system"] = system
        if model:
            body["model"] = model

        async with self._client.stream(
            "POST",
            f"{self.base_url}/v1/llm/stream",
            json=body,
            timeout=httpx.Timeout(60.0, read=60.0),
        ) as resp:
            resp.raise_for_status()
            event_name = "message"
            async for line in resp.aiter_lines():
                if line.startswith("event:"):
                    event_name = line[6:].strip() or "message"
                    continue
                if not line.startswith("data:"):
                    continue
                raw = line[5:].strip()
                if not raw:
                    continue
                try:
                    data = json.loads(raw)
                except json.JSONDecodeError:
                    continue
                yield {"event": event_name, "data": data}
                event_name = "message"

    async def embed(
        self,
        texts: list[str],
        *,
        task_type: str = "RETRIEVAL_DOCUMENT",
    ) -> dict[str, Any]:
        resp = await self._client.post(
            f"{self.base_url}/v1/embeddings",
            json={"texts": texts, "taskType": task_type},
        )
        resp.raise_for_status()
        return resp.json()

    async def stt(
        self,
        audio: bytes,
        *,
        filename: str = "audio.webm",
        content_type: str = "audio/webm",
        language: str | None = None,
        provider: str = "auto",
    ) -> dict[str, Any]:
        data: dict[str, str] = {"provider": provider}
        if language:
            data["language"] = language
        files = {"file": (filename, audio, content_type)}
        resp = await self._client.post(f"{self.base_url}/v1/stt", data=data, files=files)
        resp.raise_for_status()
        return resp.json()

    async def tts(
        self,
        text: str,
        *,
        locale: str = "en",
        provider: str | None = None,
        voice_id: str | None = None,
    ) -> tuple[bytes, str, str]:
        body: dict[str, Any] = {"text": text, "locale": locale}
        if provider:
            body["provider"] = provider
        if voice_id:
            body["voiceId"] = voice_id
        resp = await self._client.post(f"{self.base_url}/v1/tts", json=body)
        resp.raise_for_status()
        media = resp.headers.get("content-type") or "audio/wav"
        used = resp.headers.get("X-TTS-Provider") or ""
        return resp.content, media, used


def get_ai_core_client() -> AsyncAiCoreClient:
    """Lazy process-wide client (settings must have URL + key)."""
    global _client
    from app.services.ai_core.urls import ai_core_api_key, resolve_ai_core_process_url

    url = resolve_ai_core_process_url("gateway")
    key = ai_core_api_key()
    if not url or not key:
        raise RuntimeError(
            "AI core client requested but AI_CORE_URL (or AI_CORE_MGMT_URL) / AI_CORE_API_KEY empty"
        )
    if _client is None:
        _client = AsyncAiCoreClient(url, key)
    return _client



def reset_ai_core_client() -> None:
    """Test helper — drop the cached client after settings change."""
    global _client
    _client = None
