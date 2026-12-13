from fastapi import APIRouter, Response

from app.schemas.ecosystem import AiCoreStatusResponse
from app.services.ai_core.status import CACHE_TTL_SECONDS, get_ai_core_status

router = APIRouter(prefix="/ecosystem", tags=["ecosystem"])


@router.get("/ai-core", response_model=AiCoreStatusResponse)
async def get_ai_core_ecosystem_status(response: Response) -> AiCoreStatusResponse:
    """Health of the shared ai-core-service as this API sees it (cached, no URLs or keys)."""
    response.headers["Cache-Control"] = f"public, max-age={int(CACHE_TTL_SECONDS)}"
    return await get_ai_core_status()
