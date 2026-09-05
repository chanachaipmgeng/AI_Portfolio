from contextlib import asynccontextmanager
import asyncio
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text

from app.api.v1.router import api_router
from app.core.redis_client import close_redis
from app.core.settings import get_settings
from app.domain.enums import Neo4jSyncStatus
from app.persistence.neo4j.client import close_neo4j_driver
from app.persistence.postgres.database import Base, SessionLocal, engine
from app.persistence.postgres import models as _models  # noqa: F401
from app.persistence.postgres.models import Project
from app.persistence.postgres.seed import seed_all
from app.services.sync.project_sync import run_project_sync

logger = logging.getLogger(__name__)


async def _sync_pending_projects() -> None:
    async with SessionLocal() as session:
        result = await session.execute(
            select(Project.id).where(
                Project.neo4j_sync_status.in_(
                    [Neo4jSyncStatus.PENDING.value, Neo4jSyncStatus.FAILED.value]
                )
            )
        )
        project_ids = list(result.scalars().all())

    for project_id in project_ids:
        try:
            await run_project_sync(project_id)
        except Exception:  # noqa: BLE001
            logger.exception("Startup sync failed for %s", project_id)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with SessionLocal() as session:
        await seed_all(session)
        await session.execute(text("SELECT 1"))

    # Fire-and-forget so API becomes healthy quickly
    asyncio.create_task(_sync_pending_projects())

    yield

    await close_redis()
    await close_neo4j_driver()
    await engine.dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    application = FastAPI(
        title="AI_Portfolio API",
        version="0.1.0",
        lifespan=lifespan,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    application.include_router(api_router, prefix="/api/v1")
    return application


app = create_app()
