"""Neo4j vector indexes for Project / Skill embeddings."""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

from app.persistence.neo4j.client import get_neo4j_driver
from app.services.embeddings.service import embedding_dimensions

logger = logging.getLogger(__name__)

PROJECT_VECTOR_INDEX = "project_embedding"
SKILL_VECTOR_INDEX = "skill_embedding"
FULLTEXT_INDEX = "portfolio_text"

VECTOR_INDEXES: tuple[tuple[str, str], ...] = (
    (PROJECT_VECTOR_INDEX, "Project"),
    (SKILL_VECTOR_INDEX, "Skill"),
)


def _dimensions_from_options(options: Any) -> int | None:
    if not isinstance(options, dict):
        return None
    config = options.get("indexConfig") or options.get("indexconfig") or {}
    if not isinstance(config, dict):
        return None
    raw = config.get("vector.dimensions")
    if raw is None:
        raw = config.get("`vector.dimensions`")
    try:
        return int(raw) if raw is not None else None
    except (TypeError, ValueError):
        return None


async def list_vector_indexes() -> list[dict[str, Any]]:
    """Return VECTOR indexes with name + dimensions (empty if unavailable)."""
    driver = get_neo4j_driver()
    rows: list[dict[str, Any]] = []
    async with driver.session() as session:
        result = await session.run(
            """
            SHOW INDEXES
            YIELD name, type, labelsOrTypes, properties, options, state
            WHERE type = 'VECTOR'
            RETURN name, labelsOrTypes, properties, options, state
            """
        )
        async for record in result:
            rows.append(
                {
                    "name": record["name"],
                    "labelsOrTypes": list(record["labelsOrTypes"] or []),
                    "properties": list(record["properties"] or []),
                    "dimensions": _dimensions_from_options(record["options"]),
                    "state": record.get("state"),
                }
            )
    return rows


async def ensure_vector_indexes() -> None:
    """Create Project/Skill vector indexes for the active embedding dimensions.

    Drops and recreates when an existing index has a mismatched or unparseable
    dimension (e.g. after switching EMBEDDING_PROVIDER between local 64-d and Google 768-d).
    """
    dim = embedding_dimensions()
    driver = get_neo4j_driver()
    async with driver.session() as session:
        existing = {
            row["name"]: row
            for row in await _show_vector_indexes(session)
        }
        for index_name, label in VECTOR_INDEXES:
            current = existing.get(index_name)
            if current is not None:
                cur_dim = current.get("dimensions")
                # None = unparseable options — drop so IF NOT EXISTS cannot keep a stale index.
                if cur_dim is None or cur_dim != dim:
                    logger.warning(
                        "Dropping vector index %s (dimensions %s → %s)",
                        index_name,
                        cur_dim,
                        dim,
                    )
                    await session.run(f"DROP INDEX {index_name} IF EXISTS")
            await session.run(
                f"""
                CREATE VECTOR INDEX {index_name} IF NOT EXISTS
                FOR (n:{label})
                ON (n.embedding)
                OPTIONS {{
                  indexConfig: {{
                    `vector.dimensions`: $dimensions,
                    `vector.similarity_function`: 'cosine'
                  }}
                }}
                """,
                dimensions=dim,
            )
        logger.info(
            "Neo4j vector indexes ensured (%s, %s) dimensions=%s",
            PROJECT_VECTOR_INDEX,
            SKILL_VECTOR_INDEX,
            dim,
        )


async def ensure_fulltext_index() -> None:
    """English CMS text for the sparse channel. Thai questions stay on dense retrieve."""
    driver = get_neo4j_driver()
    async with driver.session() as session:
        await session.run(
            f"""
            CREATE FULLTEXT INDEX {FULLTEXT_INDEX} IF NOT EXISTS
            FOR (n:Project|Skill|Technology|Person)
            ON EACH [
              n.title, n.name, n.summary, n.methodology, n.problemContext,
              n.roleScope, n.lessonsLearned, n.quantifiedText, n.contextText,
              n.experience, n.headline, n.about, n.slug, n.category
            ]
            """
        )
    logger.info("Neo4j fulltext index ensured (%s)", FULLTEXT_INDEX)


async def mark_stale_embedding_projects_pending() -> int:
    """Mark Postgres projects PENDING when Neo4j embeddings miss active dimensions.

    Used on API startup after provider/dim changes so `_sync_pending_projects` re-embeds
    without requiring per-project Admin Retry.
    """
    from sqlalchemy import select

    from app.domain.enums import Neo4jSyncStatus
    from app.persistence.postgres.database import SessionLocal
    from app.persistence.postgres.models import Project

    dim = embedding_dimensions()
    driver = get_neo4j_driver()
    stale_ids: set[str] = set()
    async with driver.session() as session:
        result = await session.run(
            """
            MATCH (p:Project)
            WHERE p.embedding IS NULL
               OR p.embeddingDim IS NULL
               OR p.embeddingDim <> $dim
               OR p.contextText IS NULL
               OR NOT p.contextText CONTAINS 'Grounding: v2'
            RETURN p.id AS id
            UNION
            MATCH (s:Skill)-[:APPLIED_IN]->(p:Project)
            WHERE s.embedding IS NULL
               OR s.embeddingDim IS NULL
               OR s.embeddingDim <> $dim
            RETURN DISTINCT p.id AS id
            """,
            dim=dim,
        )
        async for record in result:
            pid = record.get("id")
            if pid:
                stale_ids.add(str(pid))

    if not stale_ids:
        return 0

    uuids: list[UUID] = []
    for raw in stale_ids:
        try:
            uuids.append(UUID(raw))
        except ValueError:
            logger.warning("Skipping non-UUID Neo4j project id %s", raw)

    if not uuids:
        return 0

    marked = 0
    async with SessionLocal() as session:
        result = await session.execute(select(Project).where(Project.id.in_(uuids)))
        projects = list(result.scalars().all())
        for project in projects:
            if project.neo4j_sync_status == Neo4jSyncStatus.PENDING.value:
                continue
            project.neo4j_sync_status = Neo4jSyncStatus.PENDING.value
            project.sync_error = (
                f"Re-embed required: Neo4j embeddingDim mismatch (target={dim})"
            )
            marked += 1
        if marked:
            await session.commit()

    if marked:
        logger.warning(
            "Marked %s project(s) PENDING for embedding dim=%s re-sync",
            marked,
            dim,
        )
    return marked


async def _show_vector_indexes(session) -> list[dict[str, Any]]:
    result = await session.run(
        """
        SHOW INDEXES
        YIELD name, type, options
        WHERE type = 'VECTOR'
        RETURN name, options
        """
    )
    rows: list[dict[str, Any]] = []
    async for record in result:
        rows.append(
            {
                "name": record["name"],
                "dimensions": _dimensions_from_options(record["options"]),
            }
        )
    return rows
