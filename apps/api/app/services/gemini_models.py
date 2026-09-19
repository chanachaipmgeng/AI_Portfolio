"""Shared Gemini model cascade for chat + STT."""

from __future__ import annotations

from app.core.http_client import get_http_client
from app.core.settings import get_settings

# Prefer configured model, then lite/latest aliases that often remain callable on AI Studio keys.
GEMINI_MODEL_FALLBACKS: tuple[str, ...] = (
    "gemini-flash-latest",
    "gemini-flash-lite-latest",
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
)


def gemini_model_cascade(primary: str | None = None) -> list[str]:
    settings = get_settings()
    head = (primary or "").strip() or settings.gemini_model.strip()
    ordered: list[str] = []
    for name in (head, *GEMINI_MODEL_FALLBACKS):
        if name and name not in ordered:
            ordered.append(name)
    return ordered


async def gemini_complete(
    prompt: str,
    *,
    max_output_tokens: int = 256,
    temperature: float = 0.0,
) -> str | None:
    """One non-streaming Gemini call. None when unkeyed or every model fails."""
    import httpx

    settings = get_settings()
    if not settings.google_api_key:
        return None
    body = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max_output_tokens},
    }
    client = get_http_client()
    for candidate in gemini_model_cascade(settings.gemini_model):
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}"
                f":generateContent"
            )
            try:
                response = await client.post(
                    url,
                    json=body,
                    headers={"x-goog-api-key": settings.google_api_key},
                    timeout=8.0,
                )
            except httpx.HTTPError:
                continue
            if response.status_code >= 400:
                continue
            try:
                data = response.json()
            except ValueError:
                continue
            text = ""
            for cand in data.get("candidates", []):
                for part in cand.get("content", {}).get("parts", []):
                    if part.get("text"):
                        text += part["text"]
            cleaned = text.strip()
            if cleaned:
                return cleaned
    return None
