"""Shared Gemini model cascade for chat + STT + side calls."""

from __future__ import annotations

import logging
import time
from typing import Any

from app.core.http_client import get_http_client
from app.core.settings import get_settings

logger = logging.getLogger(__name__)

# Text answers. Every id below answered a probe on a free AI Studio key (Sep 2026), ordered by
# measured time-to-first-token with `thinkingLevel: minimal`:
#   3.6-flash ~1.7 s · 3-flash-preview ~1.6 s · 3.5-flash-lite ~1.3 s · flash-lite-latest ~1.1 s ·
#   3.5-flash 6-8 s (kept last as a quota-separate safety net).
# Pro ids (`gemini-3.1-pro-preview`, `gemini-pro-latest`) and `gemini-flash-latest` return 429 on
# that tier and each 429 costs a 1.5 s retry, so they are deliberately absent. `gemini-2.5-*`
# return 404 ("no longer available to new users").
GEMINI_MODEL_FALLBACKS: tuple[str, ...] = (
    "gemini-3.6-flash",
    "gemini-3-flash-preview",
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.5-flash",
)

# Short side calls (query rewrite, listwise rerank, follow-up chips). Lite first: ~1 s, its own
# per-model RPM bucket, so a burst of side calls never steals the answer model's quota.
GEMINI_LIGHT_FALLBACKS: tuple[str, ...] = (
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3-flash-preview",
    "gemini-3.6-flash",
)

# Audio in → transcript. The dedicated transcription model first, then audio-capable Flash.
GEMINI_STT_FALLBACKS: tuple[str, ...] = (
    "gemini-3.5-transcribe",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
)

# Gemini 3.x Flash thinks by default, which adds 2-3 s before the first token on grounded QA.
# `thinkingLevel` is accepted by every id above; `thinkingBudget: 0` is rejected (400) by lite ids.
THINKING_MINIMAL: dict[str, str] = {"thinkingLevel": "minimal"}


# Seconds a model sits out after it just failed. 429 = its per-minute window; a stall or 5xx
# is an overloaded backend that rarely recovers within the next request. Tuned so an
# exhausted daily quota costs one probe per minute instead of one per Ask.
COOLDOWN_RATE_LIMITED_S = 60.0
COOLDOWN_STALLED_S = 60.0
COOLDOWN_SERVER_ERROR_S = 20.0

# In-process only (one uvicorn worker per container). Redis would be overkill for a hint.
_cooling_until: dict[str, float] = {}


def mark_unavailable(model: str, seconds: float, *, reason: str = "") -> None:
    """Skip `model` at the head of every cascade for `seconds`. Never removes it entirely."""
    cleaned = (model or "").strip()
    if not cleaned or seconds <= 0:
        return
    _cooling_until[cleaned] = time.monotonic() + seconds
    logger.info("Gemini model cooling down", extra={"model": cleaned, "seconds": seconds, "reason": reason})


def cooling_models() -> set[str]:
    now = time.monotonic()
    expired = [name for name, until in _cooling_until.items() if until <= now]
    for name in expired:
        _cooling_until.pop(name, None)
    return set(_cooling_until)


def reset_cooldowns() -> None:
    _cooling_until.clear()


def _ordered(head: str, fallbacks: tuple[str, ...]) -> list[str]:
    ordered: list[str] = []
    for name in (head, *fallbacks):
        cleaned = (name or "").strip()
        if cleaned and cleaned not in ordered:
            ordered.append(cleaned)
    cooling = cooling_models()
    if not cooling:
        return ordered
    # Cooling models move to the back rather than vanishing: if every healthy model also
    # fails this request, they are still tried before the grounded fallback.
    healthy = [name for name in ordered if name not in cooling]
    return healthy + [name for name in ordered if name in cooling]


def gemini_model_cascade(primary: str | None = None) -> list[str]:
    """Answer-generation order: configured model first, then the shared fallbacks."""
    settings = get_settings()
    head = (primary or "").strip() or settings.gemini_model.strip()
    return _ordered(head, GEMINI_MODEL_FALLBACKS)


def gemini_light_cascade(primary: str | None = None) -> list[str]:
    """Side-call order: GEMINI_LIGHT_MODEL first, then lite/fast fallbacks."""
    settings = get_settings()
    head = (primary or "").strip() or settings.gemini_light_model.strip() or settings.gemini_model.strip()
    return _ordered(head, GEMINI_LIGHT_FALLBACKS)


def gemini_stt_cascade(primary: str | None = None) -> list[str]:
    """Transcription order: GEMINI_STT_MODEL first, then audio-capable fallbacks."""
    settings = get_settings()
    head = (primary or "").strip() or settings.gemini_stt_model.strip() or settings.gemini_model.strip()
    return _ordered(head, GEMINI_STT_FALLBACKS)


def generation_config(**overrides: Any) -> dict[str, Any]:
    """`generationConfig` with minimal thinking plus caller overrides (temperature, tokens, ...)."""
    config: dict[str, Any] = {"thinkingConfig": dict(THINKING_MINIMAL)}
    config.update(overrides)
    return config


def without_thinking(body: dict[str, Any]) -> dict[str, Any] | None:
    """Copy of `body` with `thinkingConfig` removed, or None when there was none to remove.

    A model that rejects `thinkingConfig` answers 400; callers retry that one model once with
    this body before cascading, so a user-supplied GEMINI_MODEL still works.
    """
    config = body.get("generationConfig")
    if not isinstance(config, dict) or "thinkingConfig" not in config:
        return None
    stripped = {key: value for key, value in config.items() if key != "thinkingConfig"}
    return {**body, "generationConfig": stripped}


def gemini_text(data: dict[str, Any]) -> str:
    """Concatenate visible text parts of a `generateContent` response (skips thought parts)."""
    text = ""
    for cand in data.get("candidates", []):
        for part in cand.get("content", {}).get("parts", []):
            if part.get("thought"):
                continue
            if part.get("text"):
                text += part["text"]
    return text


async def gemini_complete(
    prompt: str,
    *,
    max_output_tokens: int = 256,
    temperature: float = 0.0,
    light: bool = True,
    timeout: float = 8.0,
) -> str | None:
    """One non-streaming Gemini call. None when unkeyed or every model fails.

    `light=True` (default) walks the lite cascade — right for rewrite / rerank / chips.
    When AI_CORE_URL (or AI_CORE_MGMT_URL) + AI_CORE_API_KEY are set, routes through ai-core-service.
    """
    import httpx

    from app.services.ai_core.flags import ai_core_enabled

    settings = get_settings()
    if ai_core_enabled():
        try:
            from app.services.ai_core.client import get_ai_core_client

            data = await get_ai_core_client().generate(
                [{"role": "user", "content": prompt}],
                mode="light" if light else "answer",
                temperature=temperature,
                max_output_tokens=max_output_tokens,
                timeout=timeout,
            )
            cleaned = str(data.get("text") or "").strip()
            if cleaned:
                return cleaned
        except Exception:
            logger.warning("AI core generate failed", exc_info=True)
        from app.services.ai_core.flags import ai_core_direct_fallback

        if not ai_core_direct_fallback():
            return None

    if not settings.google_api_key:
        return None
    body: dict[str, Any] = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": generation_config(temperature=temperature, maxOutputTokens=max_output_tokens),
    }
    client = get_http_client()
    cascade = gemini_light_cascade() if light else gemini_model_cascade(settings.gemini_model)
    for candidate in cascade:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}:generateContent"
        payload = body
        for _attempt in range(2):
            try:
                response = await client.post(
                    url,
                    json=payload,
                    headers={"x-goog-api-key": settings.google_api_key},
                    timeout=timeout,
                )
            except httpx.HTTPError:
                break
            if response.status_code == 400:
                plain = without_thinking(payload)
                if plain is None:
                    break
                payload = plain
                continue
            if response.status_code == 429:
                mark_unavailable(candidate, COOLDOWN_RATE_LIMITED_S, reason="429")
                break
            if response.status_code >= 500:
                mark_unavailable(candidate, COOLDOWN_SERVER_ERROR_S, reason=str(response.status_code))
                break
            if response.status_code >= 400:
                break
            try:
                data = response.json()
            except ValueError:
                break
            cleaned = gemini_text(data).strip()
            if cleaned:
                return cleaned
            break
    return None
