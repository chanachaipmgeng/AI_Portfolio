"""Neo4j vector indexes for Project / Skill embeddings."""

from __future__ import annotations

import logging
from typing import Any

from app.persistence.neo4j.client import get_neo4j_driver
from app.services.embeddings.service import embedding_dimensions

logger = logging.getLogger(__name__)

PROJECT_VECTOR_INDEX = "project_embedding"
SKILL_VECTOR_INDEX = "skill_embedding"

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
            YIELD name, type, labelsOrTypes, properties, options
            WHERE type = 'VECTOR'
            RETURN name, labelsOrTypes, properties, options
            """
        )
        async for record in result:
            rows.append(
                {
                    "name": record["name"],
                    "labelsOrTypes": list(record["labelsOrTypes"] or []),
                    "properties": list(record["properties"] or []),
                    "dimensions": _dimensions_from_options(record["options"]),
                }
            )
    return rows


async def ensure_vector_indexes() -> None:
    """Create Project/Skill vector indexes for the active embedding dimensions.

    Drops and recreates when an existing index has a mismatched dimension
    (e.g. after switching EMBEDDING_PROVIDER between local 64-d and Google 768-d).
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
            if current is not None and current.get("dimensions") not in (None, dim):
                logger.warning(
                    "Dropping vector index %s (dimensions %s → %s)",
                    index_name,
                    current.get("dimensions"),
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
