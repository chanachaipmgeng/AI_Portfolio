"""pgvector dense retrieve + optional store — dual-run behind DENSE_BACKEND=pgvector (ADR-008)."""

from __future__ import annotations

import logging
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.settings import get_settings
from app.persistence.postgres.database import SessionLocal
from app.services.embeddings.service import GOOGLE_EMBEDDING_DIM

logger = logging.getLogger(__name__)


def _vec_literal(vec: list[float]) -> str:
    return "[" + ",".join(f"{v:.8f}" for v in vec) + "]"


async def upsert_project_embedding(
    session: AsyncSession,
    project_id: UUID,
    embedding: list[float],
) -> bool:
    """Write projects.embedding when DENSE_BACKEND=pgvector and dims match the column (768)."""
    settings = get_settings()
    if settings.dense_backend.strip().lower() != "pgvector":
        return False
    if not embedding or len(embedding) != GOOGLE_EMBEDDING_DIM:
        logger.warning(
            "pgvector store skipped: need %s-d vector, got %s",
            GOOGLE_EMBEDDING_DIM,
            len(embedding) if embedding else 0,
            extra={"project_id": str(project_id)},
        )
        return False

    try:
        await session.execute(
            text(
                "UPDATE projects SET embedding = CAST(:vec AS vector) WHERE id = CAST(:id AS uuid)"
            ),
            {"vec": _vec_literal(embedding), "id": str(project_id)},
        )
        logger.info(
            "pgvector project embedding stored",
            extra={"project_id": str(project_id), "dims": len(embedding)},
        )
        return True
    except Exception:
        logger.warning(
            "pgvector store failed (non-fatal)",
            extra={"project_id": str(project_id)},
            exc_info=True,
        )
        return False


async def clear_project_embedding(session: AsyncSession, project_id: UUID) -> None:
    """Null out embedding on delete sync (best-effort)."""
    try:
        await session.execute(
            text("UPDATE projects SET embedding = NULL WHERE id = CAST(:id AS uuid)"),
            {"id": str(project_id)},
        )
    except Exception:
        logger.debug("pgvector clear failed", exc_info=True)


async def pgvector_dense_retrieve(query_vec: list[float], *, limit: int) -> list:
    """ANN over projects.embedding when populated; otherwise empty (caller falls back to Neo4j)."""
    from app.services.rag.hybrid import RetrievalHit

    if not query_vec:
        return []

    vec_literal = _vec_literal(query_vec)

    async with SessionLocal() as session:
        try:
            col = await session.execute(
                text(
                    "SELECT 1 FROM information_schema.columns "
                    "WHERE table_schema = current_schema() "
                    "AND table_name = 'projects' AND column_name = 'embedding'"
                )
            )
            if col.scalar_one_or_none() is None:
                logger.debug("pgvector: projects.embedding column missing")
                return []

            count_row = await session.execute(
                text("SELECT COUNT(*) FROM projects WHERE embedding IS NOT NULL AND published = TRUE")
            )
            if int(count_row.scalar_one() or 0) == 0:
                logger.debug("pgvector: no project embeddings stored yet")
                return []

            result = await session.execute(
                text(
                    """
                    SELECT id::text AS id,
                           slug,
                           title AS label,
                           COALESCE(summary, title, '') AS text,
                           1 - (embedding <=> CAST(:vec AS vector)) AS score
                    FROM projects
                    WHERE embedding IS NOT NULL AND published = TRUE
                    ORDER BY embedding <=> CAST(:vec AS vector)
                    LIMIT :lim
                    """
                ),
                {"vec": vec_literal, "lim": limit},
            )
        except Exception:
            logger.info("pgvector dense retrieve unavailable", exc_info=True)
            return []

        hits: list[RetrievalHit] = []
        for row in result.mappings():
            score = float(row["score"] or 0.0)
            hits.append(
                RetrievalHit(
                    id=f"pg:{row['id']}",
                    label=str(row["label"] or ""),
                    kind="Project",
                    text=str(row["text"] or ""),
                    score=score,
                    channel="dense-pg",
                    slug=str(row["slug"]) if row.get("slug") else None,
                )
            )
        return hits
