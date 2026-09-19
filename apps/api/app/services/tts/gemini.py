"""Gemini speech for chat sentences. Not an answer path — text already came from GraphRAG."""

from __future__ import annotations

import base64
import hashlib
import logging
import struct

from app.core.http_client import get_http_client
from app.core.redis_client import get_redis
from app.core.settings import get_settings

logger = logging.getLogger(__name__)

_TTL_SECONDS = 7 * 24 * 3600
_SAMPLE_RATE = 24000


def tts_cache_key(text: str, locale: str, voice: str) -> str:
    digest = hashlib.sha256(f"{locale}|{voice}|{text.strip()}".encode("utf-8")).hexdigest()
    return f"tts:v1:{digest}"


def pcm_to_wav(pcm: bytes, rate: int = _SAMPLE_RATE) -> bytes:
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        36 + len(pcm),
        b"WAVE",
        b"fmt ",
        16,
        1,
        1,
        rate,
        rate * 2,
        2,
        16,
        b"data",
        len(pcm),
    )
    return header + pcm


def _audio_bytes(payload: dict) -> bytes | None:
    candidates = payload.get("candidates") or []
    if not candidates:
        return None
    parts = ((candidates[0].get("content") or {}).get("parts")) or []
    for part in parts:
        inline = part.get("inlineData") or part.get("inline_data") or {}
        data = inline.get("data")
        if isinstance(data, str) and data:
            try:
                return base64.b64decode(data)
            except Exception:
                return None
    return None


def _as_wav(raw: bytes) -> bytes:
    if raw.startswith(b"RIFF"):
        return raw
    return pcm_to_wav(raw)


async def _cache_get(key: str) -> bytes | None:
    try:
        redis = get_redis()
        stored = await redis.get(key)
    except Exception:
        logger.warning("TTS cache read failed", exc_info=True)
        return None
    if not stored:
        return None
    try:
        return base64.b64decode(stored)
    except Exception:
        return None


async def _cache_put(key: str, wav: bytes) -> None:
    try:
        redis = get_redis()
        await redis.set(key, base64.b64encode(wav).decode("ascii"), ex=_TTL_SECONDS)
    except Exception:
        logger.warning("TTS cache write failed", exc_info=True)


async def synthesize_speech(text: str, locale: str) -> bytes | None:
    settings = get_settings()
    if not settings.google_api_key:
        return None
    spoken = " ".join(text.split())[:500]
    if not spoken:
        return None
    voice = settings.gemini_tts_voice or "Kore"
    key = tts_cache_key(spoken, locale, voice)
    cached = await _cache_get(key)
    if cached:
        return cached

    body = {
        "contents": [{"role": "user", "parts": [{"text": spoken}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}},
        },
    }
    client = get_http_client()
    models = [settings.gemini_tts_model]
    if "gemini-2.5-flash-preview-tts" not in models:
        models.append("gemini-2.5-flash-preview-tts")
    for model in models:
        if not model:
            continue
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            response = await client.post(
                url,
                headers={"x-goog-api-key": settings.google_api_key, "Content-Type": "application/json"},
                json=body,
                timeout=25.0,
            )
        except Exception:
            logger.warning("TTS request failed", extra={"model": model}, exc_info=True)
            continue
        if response.status_code >= 400:
            logger.info("TTS model unavailable", extra={"model": model, "status": response.status_code})
            continue
        raw = _audio_bytes(response.json())
        if not raw:
            continue
        wav = _as_wav(raw)
        await _cache_put(key, wav)
        return wav
    return None
