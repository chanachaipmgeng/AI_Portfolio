from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from sqlalchemy import select, text
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1.router import api_router
from app.core.http_client import close_http_client, get_http_client
from app.core.logging import RequestContextMiddleware, configure_logging
from app.core.metrics import metrics_payload
from app.core.redis_client import close_redis
from app.core.settings import get_settings
from app.persistence.neo4j.client import close_neo4j_driver
from app.persistence.neo4j.indexes import (
    ensure_fulltext_index,
    ensure_vector_indexes,
    mark_stale_embedding_projects_pending,
)
from app.persistence.postgres.database import Base, SessionLocal, engine
from app.persistence.postgres import models as _models  # noqa: F401
from app.domain.enums import Neo4jSyncStatus
from app.persistence.postgres.models import Project
from app.persistence.postgres.alembic_runner import run_alembic_upgrade
from app.persistence.postgres.schema_patches import ensure_schema_patches
from app.persistence.postgres.seed import seed_all
from app.services.graph.metrics import recompute_graph_metrics
from app.services.media.storage import ensure_media_root
from app.services.sync.kafka_bus import start_kafka, stop_kafka
from app.services.sync.project_sync import run_project_sync

logger = logging.getLogger(__name__)


async def _sync_pending_projects() -> None:
    """Only PENDING/FAILED — avoid re-embedding every publish on restart (Gemini quota)."""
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
    settings = get_settings()
    ensure_media_root(settings)

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await ensure_schema_patches(conn)

    # Dual-run: stamp/apply Alembic after patches (idempotent ADD COLUMN IF NOT EXISTS).
    try:
        run_alembic_upgrade()
    except Exception:  # noqa: BLE001
        logger.exception("Alembic startup upgrade failed")

    async with SessionLocal() as session:
        await seed_all(session)
        await session.execute(text("SELECT 1"))

    try:
        await ensure_vector_indexes()
        await mark_stale_embedding_projects_pending()
    except Exception:  # noqa: BLE001
        logger.exception("Failed to ensure Neo4j vector indexes on startup")

    try:
        await ensure_fulltext_index()
    except Exception:  # noqa: BLE001
        logger.exception("Failed to ensure Neo4j fulltext index on startup")

    get_http_client()

    # Await pending sync before serving so graph metrics are ready for smoke/CI.
    await _sync_pending_projects()

    try:
        await recompute_graph_metrics()
    except Exception:  # noqa: BLE001
        logger.exception("Failed to recompute graph metrics/layout on startup")

    try:
        await start_kafka()
    except Exception:  # noqa: BLE001
        logger.exception("Kafka startup failed (non-fatal)")

    yield

    await stop_kafka()
    await close_http_client()
    await close_redis()
    await close_neo4j_driver()
    await engine.dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.app_env)
    application = FastAPI(
        title="AI_Portfolio API",
        version="0.1.0",
        lifespan=lifespan,
        docs_url=None if settings.app_env == "production" else "/docs",
        redoc_url=None if settings.app_env == "production" else "/redoc",
        openapi_url=None if settings.app_env == "production" else "/openapi.json",
    )
    application.add_middleware(RequestContextMiddleware)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException):
        request_id = getattr(request.state, "request_id", None)
        if exc.status_code >= 500:
            logger.error(
                "HTTP error",
                extra={
                    "request_id": request_id,
                    "status": exc.status_code,
                    "path": request.url.path,
                    "event": "http_exception",
                },
            )
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail, "request_id": request_id},
            headers={"X-Request-ID": request_id} if request_id else {},
        )

    @application.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):
        request_id = getattr(request.state, "request_id", None)
        return JSONResponse(
            status_code=422,
            content={"detail": exc.errors(), "request_id": request_id},
            headers={"X-Request-ID": request_id} if request_id else {},
        )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        request_id = getattr(request.state, "request_id", None)
        logger.exception(
            "Unhandled exception",
            extra={
                "request_id": request_id,
                "path": request.url.path,
                "event": "unhandled_exception",
            },
        )
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal server error", "request_id": request_id},
            headers={"X-Request-ID": request_id} if request_id else {},
        )

    application.include_router(api_router, prefix="/api/v1")

    @application.get("/metrics", include_in_schema=False)
    async def root_metrics() -> Response:
        """Prometheus scrape path (also mirrored at /api/v1/metrics)."""
        body, content_type = metrics_payload()
        return Response(content=body, media_type=content_type)

    return application


app = create_app()
