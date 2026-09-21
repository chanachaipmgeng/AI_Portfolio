"""pgvector dense retrieve stub — dual-run behind DENSE_BACKEND=pgvector (ADR-008)."""

from __future__ import annotations

import logging

from sqlalchemy import text

from app.persistence.postgres.database import SessionLocal
from app.services.rag.hybrid import RetrievalHit

logger = logging.getLogger(__name__)


async def pgvector_dense_retrieve(query_vec: list[float], *, limit: int) -> list[RetrievalHit]:
    """ANN over projects.embedding when populated; otherwise empty (caller falls back to Neo4j)."""
    if not query_vec:
        return []

    vec_literal = "[" + ",".join(f"{v:.8f}" for v in query_vec) + "]"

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

            # Cosine distance via pgvector operator (<=>); lower is closer.
            result = await session.execute(
                text(
                    f"""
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
