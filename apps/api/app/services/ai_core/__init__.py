"""Optional cutover to shared ai-core-service (Phase 1 gateway)."""

from app.services.ai_core.client import AsyncAiCoreClient, get_ai_core_client
from app.services.ai_core.flags import ai_core_enabled

__all__ = ["AsyncAiCoreClient", "ai_core_enabled", "get_ai_core_client"]
