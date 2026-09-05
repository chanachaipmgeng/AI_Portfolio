from fastapi import APIRouter, Depends, Response
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis_client import check_redis
from app.persistence.neo4j.client import check_neo4j
from app.persistence.postgres.database import get_db
from app.schemas.health import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def get_health(response: Response, db: AsyncSession = Depends(get_db)) -> HealthResponse:
    postgres_status = "down"
    try:
        await db.execute(text("SELECT 1"))
        postgres_status = "up"
    except Exception:
        postgres_status = "down"

    neo4j_status = "up" if await check_neo4j() else "down"
    redis_status = "up" if await check_redis() else "down"

    statuses = [postgres_status, neo4j_status, redis_status]
    if all(s == "up" for s in statuses):
        overall = "ok"
    elif any(s == "up" for s in statuses):
        overall = "degraded"
    else:
        overall = "error"

    # Keep 200 for ok/degraded so partial outages remain observable.
    # Full outage returns 503 for deploy gates.
    if overall == "error":
        response.status_code = 503

    return HealthResponse(
        status=overall,
        postgres=postgres_status,
        neo4j=neo4j_status,
        redis=redis_status,
    )
