"""Shared Gemini model cascade for chat + STT."""

from __future__ import annotations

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
