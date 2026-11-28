"""Feature flag: AI core cutover is on only when URL and API key are both set."""

from __future__ import annotations

from app.core.settings import get_settings


def ai_core_enabled() -> bool:
    settings = get_settings()
    return bool(settings.ai_core_url.strip() and settings.ai_core_api_key.strip())
