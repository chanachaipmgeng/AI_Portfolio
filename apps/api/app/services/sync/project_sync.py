from __future__ import annotations

import logging
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.domain.enums import Neo4jSyncStatus, SyncLogStatus
from app.persistence.postgres.database import SessionLocal
from app.persistence.postgres.models import Project, ProfileSettings, SyncLog
from app.services.graph.metrics import build_sync_payload, delete_project_graph, upsert_project_graph

logger = logging.getLogger(__name__)

PROFILE_KEY = "default"


async def enqueue_project_sync(project_id: UUID, triggered_by: UUID | None = None) -> None:
    """Entry point for FastAPI BackgroundTasks."""
    await run_project_sync(project_id, triggered_by=triggered_by)


async def run_project_sync(project_id: UUID, triggered_by: UUID | None = None) -> None:
    async with SessionLocal() as session:
        result = await session.execute(
            select(Project)
            .where(Project.id == project_id)
            .options(selectinload(Project.skills), selectinload(Project.artifacts))
        )
        project = result.scalar_one_or_none()
        if project is None:
            logger.warning("Sync skipped; project %s not found", project_id)
            return

        log = SyncLog(
            project_id=project.id,
            triggered_by=triggered_by,
            status=SyncLogStatus.PENDING.value,
            message="Sync started",
        )
        session.add(log)
        project.neo4j_sync_status = Neo4jSyncStatus.PENDING.value
        project.sync_error = None
        await session.commit()
        await session.refresh(log)

        try:
            profile_row = await session.execute(
                select(ProfileSettings).where(ProfileSettings.key == PROFILE_KEY)
            )
            profile_settings = profile_row.scalar_one_or_none()
            profile_payload = dict(profile_settings.payload) if profile_settings else None

            payload = await build_sync_payload(
                project.id,
                slug=project.slug,
                title=project.title,
                summary=project.summary,
                methodology=project.methodology,
                problem_context=project.problem_context,
                role_scope=project.role_scope,
                lessons_learned=project.lessons_learned,
                quantified_results=list(project.quantified_results or []),
                artifacts=[
                    {
                        "title": art.title,
                        "caption": art.caption,
                        "kind": art.kind,
                        "alt_text": art.alt_text,
                        "url": art.url,
                    }
                    for art in (project.artifacts or [])
                ],
                gallery=list(project.gallery or []),
                category=project.category,
                client=project.client,
                period=project.period,
                skills=[
                    {
                        "id": str(skill.id),
                        "name": skill.name,
                        "slug": skill.slug,
                        "category": skill.category,
                    }
                    for skill in project.skills
                ],
                profile_payload=profile_payload,
            )
            await upsert_project_graph(payload)

            try:
                from app.services.rag.pgvector_dense import upsert_project_embedding

                await upsert_project_embedding(
                    session,
                    project.id,
                    list(payload.get("project_embedding") or []),
                )
            except Exception:  # noqa: BLE001
                logger.warning(
                    "pgvector embedding store failed after Neo4j upsert",
                    extra={"event": "pgvector_store_failed", "project_id": str(project_id)},
                    exc_info=True,
                )

            project.neo4j_sync_status = Neo4jSyncStatus.SYNCED.value
            project.sync_error = None
            log.status = SyncLogStatus.SYNCED.value
            log.message = "Neo4j upsert and metrics complete"
            log.finished_at = datetime.now(UTC)
            await session.commit()
            try:
                from app.core.metrics import inc_neo4j_sync

                inc_neo4j_sync("synced")
            except Exception:  # noqa: BLE001
                pass
            try:
                from app.core.semantic_cache import invalidate_semantic_cache

                await invalidate_semantic_cache()
            except Exception:  # noqa: BLE001
                logger.warning(
                    "Semantic cache invalidate failed after sync",
                    extra={"event": "semcache_invalidate_failed", "project_id": str(project_id)},
                )
            try:
                from app.services.sync.kafka_bus import publish_project_upserted

                await publish_project_upserted(project.id, slug=project.slug)
            except Exception:  # noqa: BLE001
                logger.warning(
                    "Kafka publish failed after sync",
                    extra={"event": "kafka_publish_failed", "project_id": str(project_id)},
                )
        except Exception as exc:  # noqa: BLE001 — persist failure for admin retry
            logger.exception(
                "Project sync failed",
                extra={
                    "event": "sync_failed",
                    "project_id": str(project_id),
                },
            )
            project.neo4j_sync_status = Neo4jSyncStatus.FAILED.value
            project.sync_error = str(exc)
            log.status = SyncLogStatus.FAILED.value
            log.message = str(exc)
            log.finished_at = datetime.now(UTC)
            await session.commit()
            try:
                from app.core.metrics import inc_neo4j_sync

                inc_neo4j_sync("failed")
            except Exception:  # noqa: BLE001
                pass
        else:
            logger.info(
                "Project sync complete",
                extra={
                    "event": "sync_synced",
                    "project_id": str(project_id),
                },
            )


async def enqueue_project_delete_sync(project_id: UUID) -> None:
    try:
        await delete_project_graph(str(project_id))
    except Exception:  # noqa: BLE001
        logger.exception("Failed to delete project %s from Neo4j", project_id)
    try:
        async with SessionLocal() as session:
            from app.services.rag.pgvector_dense import clear_project_embedding

            await clear_project_embedding(session, project_id)
            await session.commit()
    except Exception:  # noqa: BLE001
        logger.debug("pgvector clear on delete failed", exc_info=True)
    try:
        from app.services.sync.kafka_bus import publish_project_deleted

        await publish_project_deleted(project_id)
    except Exception:  # noqa: BLE001
        logger.debug("Kafka delete publish failed", exc_info=True)
