"""Gemini speech for chat sentences. Not an answer path — text already came from GraphRAG."""

from __future__ import annotations

import base64
import hashlib
import logging
import struct

import httpx

from app.core.http_client import get_http_client
from app.core.redis_client import get_redis
from app.core.settings import get_settings
from app.services.gemini_models import (
    COOLDOWN_RATE_LIMITED_S,
    COOLDOWN_SERVER_ERROR_S,
    cooling_models,
    mark_unavailable,
)

logger = logging.getLogger(__name__)

_TTL_SECONDS = 7 * 24 * 3600
_SAMPLE_RATE = 24000
# Free AI Studio keys have no Pro TTS quota (`gemini-2.5-pro-preview-tts` → 429).
# `gemini-2.5-flash-preview-tts` answers 400 on new keys. Keep both out of the default list;
# an explicit GEMINI_TTS_MODEL override can still select either.
_TTS_FALLBACKS = (
    "gemini-3.1-flash-tts-preview",
)
# One sentence (≤500 chars) synthesises in 1-5 s. Past this the client's browser voice is
# a better experience than a longer wait.
_PER_MODEL_TIMEOUT_S = 12.0
# Bumped when delivery style changes so Redis does not replay rushed clips.
_CACHE_VERSION = "v3"


def tts_model_order(primary: str) -> list[str]:
    ordered: list[str] = []
    for name in (primary, *_TTS_FALLBACKS):
        cleaned = (name or "").strip()
        if cleaned and cleaned not in ordered:
            ordered.append(cleaned)
    cooling = cooling_models()
    if not cooling:
        return ordered
    return [n for n in ordered if n not in cooling] + [n for n in ordered if n in cooling]


def tts_cache_key(text: str, locale: str, voice: str) -> str:
    digest = hashlib.sha256(f"{locale}|{voice}|{text.strip()}".encode("utf-8")).hexdigest()
    return f"tts:gemini:{_CACHE_VERSION}:{digest}"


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


def _tts_prompt(spoken: str, locale: str) -> str:
    """Style the delivery; the model must speak only the transcript, not these notes."""
    if locale == "th":
        return (
            "อ่านข้อความต่อไปนี้เป็นภาษาไทย น้ำเสียงคุย ไม่ใช่ข่าวหรือพากย์สารคดี "
            "เว้นจังหวะสั้นๆ ตามวลี อย่าเร่ง และอย่าอ่านวงเล็บอ้างอิง "
            "ห้ามอ่านคำสั่งนี้\n\n"
            f"ข้อความ:\n{spoken}"
        )
    return (
        "Read the transcript aloud. Speak calmly and conversationally, "
        "slightly slower than usual, with short natural pauses between phrases. "
        "Do not rush. Do not read these instructions.\n\n"
        f"Transcript:\n{spoken}"
    )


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
        "contents": [{"role": "user", "parts": [{"text": _tts_prompt(spoken, locale)}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}},
        },
    }
    client = get_http_client()
    for model in tts_model_order(settings.gemini_tts_model):
        if not model:
            continue
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            response = await client.post(
                url,
                headers={"x-goog-api-key": settings.google_api_key, "Content-Type": "application/json"},
                json=body,
                timeout=_PER_MODEL_TIMEOUT_S,
            )
        except httpx.TimeoutException:
            logger.warning("TTS request timed out", extra={"model": model})
            # Short cool-down: auto-speak can queue several sentences; a 60 s stall
            # ban after one slow clip turns every follow-up into an instant 503.
            mark_unavailable(model, 15.0, reason="stalled")
            continue
        except Exception:
            logger.warning("TTS request failed", extra={"model": model}, exc_info=True)
            continue
        if response.status_code >= 400:
            logger.info("TTS model unavailable", extra={"model": model, "status": response.status_code})
            if response.status_code == 429:
                mark_unavailable(model, COOLDOWN_RATE_LIMITED_S, reason="429")
            elif response.status_code >= 500:
                mark_unavailable(model, COOLDOWN_SERVER_ERROR_S, reason=str(response.status_code))
            continue
        raw = _audio_bytes(response.json())
        if not raw:
            continue
        wav = _as_wav(raw)
        await _cache_put(key, wav)
        return wav
    return None
