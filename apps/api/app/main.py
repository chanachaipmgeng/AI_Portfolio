from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.v1.router import api_router
from app.core.redis_client import close_redis
from app.core.settings import get_settings
from app.persistence.neo4j.client import close_neo4j_driver
from app.persistence.postgres.database import Base, SessionLocal, engine
from app.persistence.postgres import models as _models  # noqa: F401
from app.persistence.postgres.seed import ensure_admin_user


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with SessionLocal() as session:
        await ensure_admin_user(session)
        await session.execute(text("SELECT 1"))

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
