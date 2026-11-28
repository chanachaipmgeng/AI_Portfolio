"""Resolve AI-core gateway URL (explicit env or management BFF).

Products may set `AI_CORE_URL` directly, or a single `AI_CORE_MGMT_URL` pointing at
ai-core `apps/mgmt` (:8093). Explicit `AI_CORE_URL` always wins.
"""

from __future__ import annotations

from typing import Literal

from app.core.settings import get_settings

ProcessId = Literal["gateway"]


def _mgmt_root() -> str:
    return get_settings().ai_core_mgmt_url.strip().rstrip("/")


def resolve_ai_core_process_url(process: ProcessId = "gateway", explicit: str | None = None) -> str:
    """Return the HTTP base for a core process (no trailing slash)."""
    if explicit is None:
        explicit = get_settings().ai_core_url
    value = (explicit or "").strip().rstrip("/")
    if value:
        return value
    mgmt = _mgmt_root()
    if not mgmt:
        return ""
    return f"{mgmt}/v1/core/{process}"


def ai_core_api_key() -> str:
    return get_settings().ai_core_api_key.strip()
