"""Optional cutover to shared ai-core-service (Phase 1 gateway)."""

from app.services.ai_core.client import AsyncAiCoreClient, get_ai_core_client
from app.services.ai_core.flags import ai_core_enabled, ai_core_mgmt_enabled
from app.services.ai_core.urls import resolve_ai_core_process_url

__all__ = [
    "AsyncAiCoreClient",
    "ai_core_enabled",
    "ai_core_mgmt_enabled",
    "get_ai_core_client",
    "resolve_ai_core_process_url",
]
