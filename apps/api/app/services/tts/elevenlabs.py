"""ElevenLabs speech for chat sentences (optional; GraphRAG answers stay text-first)."""

from __future__ import annotations

import base64
import hashlib
import logging

import httpx

from app.core.http_client import get_http_client
from app.core.redis_client import get_redis
from app.core.settings import get_settings

logger = logging.getLogger(__name__)

_TIMEOUT_S = 15.0
_TTL_SECONDS = 7 * 24 * 3600
_DEFAULT_MODEL = "eleven_multilingual_v2"
_CACHE_VERSION = "v1"

# Curated voices for the public voice picker (id, label, locale hint).
CURATED_VOICES: tuple[dict[str, str], ...] = (
    {"id": "21m00Tcm4TlvDq8ikWAM", "label": "Rachel (EN)", "locale": "en"},
    {"id": "EXAVITQu4vr4xnSDxMaL", "label": "Sarah (EN)", "locale": "en"},
    {"id": "pNInz6obpgDQGcFmaJgB", "label": "Adam (EN)", "locale": "en"},
    {"id": "XB0fDUnXU5powFXDhCwa", "label": "Charlotte (EN/multilingual)", "locale": "en"},
    {"id": "N2lVS1w4EtoT3dr4eOWO", "label": "Callum (EN)", "locale": "en"},
)


def elevenlabs_available() -> bool:
    settings = get_settings()
    return bool(settings.elevenlabs_api_key.strip() and settings.elevenlabs_voice_id.strip())


def elevenlabs_cache_key(text: str, locale: str, voice_id: str) -> str:
    digest = hashlib.sha256(
        f"elevenlabs|{locale}|{voice_id}|{text.strip()}".encode("utf-8")
    ).hexdigest()
    return f"tts:elevenlabs:{_CACHE_VERSION}:{digest}"


async def _cache_get(key: str) -> bytes | None:
    try:
        stored = await get_redis().get(key)
    except Exception:
        logger.warning("ElevenLabs TTS cache read failed", exc_info=True)
        return None
    if not stored:
        return None
    try:
        return base64.b64decode(stored)
    except Exception:
        return None


async def _cache_put(key: str, audio: bytes) -> None:
    try:
        await get_redis().set(key, base64.b64encode(audio).decode("ascii"), ex=_TTL_SECONDS)
    except Exception:
        logger.warning("ElevenLabs TTS cache write failed", exc_info=True)


def list_curated_voices() -> list[dict[str, str]]:
    settings = get_settings()
    default_id = settings.elevenlabs_voice_id.strip()
    out = [dict(v) for v in CURATED_VOICES]
    if default_id and not any(v["id"] == default_id for v in out):
        out.insert(0, {"id": default_id, "label": "Default (env)", "locale": "en"})
    return out


async def synthesize_speech_elevenlabs(
    text: str,
    locale: str,
    *,
    voice_id: str | None = None,
) -> tuple[bytes, str] | None:
    """Return (audio bytes, media type) — mp3 via ElevenLabs streaming TTS (buffered)."""
    settings = get_settings()
    api_key = settings.elevenlabs_api_key.strip()
    resolved_voice = (voice_id or settings.elevenlabs_voice_id or "").strip()
    if not api_key or not resolved_voice:
        return None

    spoken = " ".join(text.split())[:500]
    if not spoken:
        return None

    key = elevenlabs_cache_key(spoken, locale, resolved_voice)
    cached = await _cache_get(key)
    if cached:
        return cached, "audio/mpeg"

    # `/stream` + optimize_streaming_latency: lower TTFB; we still buffer the full clip
    # so the browser can decodeAudioData (mp3 MSE is uneven across browsers).
    url = (
        f"https://api.elevenlabs.io/v1/text-to-speech/{resolved_voice}/stream"
        f"?optimize_streaming_latency=3&output_format=mp3_44100_128"
    )
    headers = {
        "xi-api-key": api_key,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg",
    }
    body = {
        "text": spoken,
        "model_id": _DEFAULT_MODEL,
        "language_code": "th" if (locale or "").lower().startswith("th") else "en",
    }
    client = get_http_client()
    try:
        async with client.stream(
            "POST",
            url,
            headers=headers,
            json=body,
            timeout=_TIMEOUT_S,
        ) as response:
            if response.status_code >= 400:
                logger.info(
                    "ElevenLabs TTS unavailable",
                    extra={"status": response.status_code, "locale": locale},
                )
                return None
            chunks: list[bytes] = []
            async for chunk in response.aiter_bytes():
                if chunk:
                    chunks.append(chunk)
            raw = b"".join(chunks)
    except httpx.TimeoutException:
        logger.warning("ElevenLabs TTS timed out")
        return None
    except Exception:
        logger.warning("ElevenLabs TTS request failed", exc_info=True)
        return None

    if not raw:
        return None
    await _cache_put(key, raw)
    return raw, "audio/mpeg"
