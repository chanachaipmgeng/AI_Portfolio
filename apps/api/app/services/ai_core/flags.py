"""Feature flags: AI core cutover requires resolved URL + API key (both set)."""

from __future__ import annotations

from app.services.ai_core.urls import ai_core_api_key, resolve_ai_core_process_url


def ai_core_enabled() -> bool:
    """Phase 1 LLM/embed/STT/TTS gateway (`AI_CORE_URL` or via `AI_CORE_MGMT_URL`)."""
    return bool(resolve_ai_core_process_url("gateway") and ai_core_api_key())


def ai_core_direct_fallback() -> bool:
    """Per-call fallback to this API's own provider keys when ai-core cannot serve."""
    from app.core.settings import get_settings

    return bool(get_settings().ai_core_direct_fallback)


def ai_core_mgmt_enabled() -> bool:
    """True when the management BFF base is configured (with API key)."""
    from app.core.settings import get_settings

    return bool(get_settings().ai_core_mgmt_url.strip() and ai_core_api_key())
