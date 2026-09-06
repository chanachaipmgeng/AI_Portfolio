from __future__ import annotations

import base64
import logging
from typing import Literal

import httpx

from app.core.settings import get_settings
from app.services.stt.whisper import normalize_audio_content_type

logger = logging.getLogger(__name__)

SttLanguage = Literal["en", "th"] | None


def gemini_stt_available() -> bool:
    return bool(get_settings().google_api_key.strip())


# Prefer configured model, then aliases known to work with AI Studio keys after 1.5 retirement.
_STT_MODEL_FALLBACKS = (
    "gemini-flash-latest",
    "gemini-flash-lite-latest",
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
)


def _stt_models() -> list[str]:
    settings = get_settings()
    primary = (settings.gemini_stt_model or "").strip() or settings.gemini_model.strip()
    ordered: list[str] = []
    for name in (primary, *_STT_MODEL_FALLBACKS):
        if name and name not in ordered:
            ordered.append(name)
    return ordered


def _normalize_audio_mime(content_type: str | None, filename: str) -> str:
    """Force audio/* for browser MediaRecorder webm (never video/webm)."""
    mime = normalize_audio_content_type(content_type, filename)
    if mime == "video/webm" or mime.endswith("/webm"):
        return "audio/webm"
    if not mime.startswith("audio/"):
        lower = (filename or "").lower()
        if lower.endswith(".webm"):
            return "audio/webm"
        if lower.endswith(".wav"):
            return "audio/wav"
        if lower.endswith(".ogg"):
            return "audio/ogg"
        return "audio/webm"
    return mime


def _transcribe_prompt(language: SttLanguage) -> str:
    if language == "th":
        return (
            "Transcribe the spoken audio to text. The speaker is likely using Thai "
            "(or mixed Thai/English technical terms). Return ONLY the transcript — "
            "no quotes, labels, or commentary."
        )
    if language == "en":
        return (
            "Transcribe the spoken audio to text. The speaker is likely using English. "
            "Return ONLY the transcript — no quotes, labels, or commentary."
        )
    return (
        "Transcribe the spoken audio to text exactly. "
        "Return ONLY the transcript — no quotes, labels, or commentary."
    )


async def transcribe_gemini(
    *,
    audio: bytes,
    filename: str,
    content_type: str | None,
    language: SttLanguage = None,
) -> str:
    settings = get_settings()
    api_key = settings.google_api_key.strip()
    if not api_key:
        raise RuntimeError("Google API key is not configured")

    mime = _normalize_audio_mime(content_type, filename)
    body = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"text": _transcribe_prompt(language)},
                    {
                        "inline_data": {
                            "mime_type": mime,
                            "data": base64.b64encode(audio).decode("ascii"),
                        }
                    },
                ],
            }
        ],
        "generationConfig": {"temperature": 0.0, "maxOutputTokens": 1024},
    }

    last_error = "Gemini STT failed"
    async with httpx.AsyncClient(timeout=60.0) as client:
        for model in _stt_models():
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            )
            response = await client.post(
                url,
                json=body,
                headers={"x-goog-api-key": api_key},
            )
            if response.status_code == 404:
                logger.warning(
                    "Gemini STT model unavailable; trying next",
                    extra={"status": 404, "model": model, "body": response.text[:200]},
                )
                last_error = f"Gemini STT error (404, model={model})"
                continue
            if response.status_code >= 400:
                logger.warning(
                    "Gemini STT failed",
                    extra={
                        "status": response.status_code,
                        "body": response.text[:300],
                        "model": model,
                    },
                )
                raise RuntimeError(f"Gemini STT error ({response.status_code})")

            payload = response.json()
            parts: list[str] = []
            for cand in payload.get("candidates", []):
                for part in cand.get("content", {}).get("parts", []):
                    text = part.get("text")
                    if text:
                        parts.append(str(text))
            text = "".join(parts).strip()
            if not text:
                raise RuntimeError("Gemini returned an empty transcript")
            # Strip common wrapping quotes from over-helpful models.
            if len(text) >= 2 and text[0] == text[-1] and text[0] in "\"'“”":
                text = text[1:-1].strip()
            return text

    raise RuntimeError(last_error)
