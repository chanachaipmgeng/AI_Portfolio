from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass
from typing import Any

from app.persistence.neo4j.client import get_neo4j_driver
from app.persistence.neo4j.indexes import PROJECT_VECTOR_INDEX, SKILL_VECTOR_INDEX
from app.services.embeddings.service import cosine_similarity, embed_text

logger = logging.getLogger(__name__)


@dataclass
class RetrievalHit:
    id: str
    label: str
    kind: str
    text: str
    score: float
    channel: str


def weighted_rrf(
    ranked_lists: list[list[RetrievalHit]],
    weights: list[float],
    k: int = 60,
) -> list[RetrievalHit]:
    """Weighted Reciprocal Rank Fusion across retrieval channels."""
    fused: dict[str, dict[str, Any]] = {}
    for weight, hits in zip(weights, ranked_lists, strict=True):
        for rank, hit in enumerate(hits, start=1):
            entry = fused.setdefault(
                hit.id,
                {
                    "hit": hit,
                    "score": 0.0,
                },
            )
            entry["score"] += weight * (1.0 / (k + rank))
            # Keep the richest text snippet
            if len(hit.text) > len(entry["hit"].text):
                entry["hit"] = hit

    ordered = sorted(fused.values(), key=lambda x: x["score"], reverse=True)
    results: list[RetrievalHit] = []
    for item in ordered:
        hit: RetrievalHit = item["hit"]
        results.append(
            RetrievalHit(
                id=hit.id,
                label=hit.label,
                kind=hit.kind,
                text=hit.text,
                score=float(item["score"]),
                channel="wrrf",
            )
        )
    return results


async def dense_retrieve(
    question: str,
    limit: int = 8,
    *,
    query_vec: list[float] | None = None,
) -> list[RetrievalHit]:
    vec = query_vec if query_vec is not None else await embed_text(question)
    try:
        hits = await _dense_retrieve_vector_index(vec, limit=limit)
        if hits:
            return hits
    except Exception:  # noqa: BLE001
        logger.info("Vector index dense retrieve unavailable; falling back to scan+cosine")
    return await _dense_retrieve_scan(vec, limit=limit)


async def _dense_retrieve_vector_index(
    query_vec: list[float], *, limit: int
) -> list[RetrievalHit]:
    """ANN via Neo4j vector indexes (Project + Skill)."""
    driver = get_neo4j_driver()
    per_index = max(limit, 4)
    hits: list[RetrievalHit] = []
    async with driver.session() as session:
        for index_name in (PROJECT_VECTOR_INDEX, SKILL_VECTOR_INDEX):
            result = await session.run(
                """
                CALL db.index.vector.queryNodes($index_name, $k, $embedding)
                YIELD node, score
                RETURN node.id AS id,
                       coalesce(node.title, node.name, node.slug, node.id) AS label,
                       labels(node)[0] AS kind,
                       coalesce(node.summary, node.methodology, node.category, '') AS text,
                       score AS score
                """,
                index_name=index_name,
                k=per_index,
                embedding=query_vec,
            )
            async for record in result:
                hits.append(
                    RetrievalHit(
                        id=str(record["id"]),
                        label=str(record["label"]),
                        kind=str(record["kind"]),
                        text=str(record["text"] or record["label"]),
                        score=float(record["score"]),
                        channel="dense",
                    )
                )
    hits.sort(key=lambda h: h.score, reverse=True)
    return hits[:limit]


async def _dense_retrieve_scan(query_vec: list[float], *, limit: int) -> list[RetrievalHit]:
    """Fallback: scan embeddings and cosine in Python."""
    driver = get_neo4j_driver()
    hits: list[RetrievalHit] = []
    async with driver.session() as session:
        result = await session.run(
            """
            MATCH (n)
            WHERE (n:Project OR n:Skill)
              AND n.embedding IS NOT NULL
            RETURN n.id AS id,
                   coalesce(n.title, n.name, n.slug, n.id) AS label,
                   labels(n)[0] AS kind,
                   coalesce(n.summary, n.methodology, n.category, '') AS text,
                   n.embedding AS embedding
            """
        )
        async for record in result:
            embedding = record["embedding"]
            if not embedding:
                continue
            score = cosine_similarity(query_vec, [float(v) for v in embedding])
            hits.append(
                RetrievalHit(
                    id=str(record["id"]),
                    label=str(record["label"]),
                    kind=str(record["kind"]),
                    text=str(record["text"] or record["label"]),
                    score=score,
                    channel="dense",
                )
            )
    hits.sort(key=lambda h: h.score, reverse=True)
    return hits[:limit]


async def sparse_retrieve(question: str, limit: int = 8) -> list[RetrievalHit]:
    tokens = [t for t in question.lower().split() if len(t) > 2][:8]
    if not tokens:
        return []
    driver = get_neo4j_driver()
    hits: list[RetrievalHit] = []
    async with driver.session() as session:
        result = await session.run(
            """
            MATCH (n)
            WHERE n:Project OR n:Skill OR n:Technology
            WITH n,
                 toLower(coalesce(n.title, '') + ' ' + coalesce(n.name, '') + ' ' +
                         coalesce(n.summary, '') + ' ' + coalesce(n.methodology, '') + ' ' +
                         coalesce(n.slug, '')) AS blob
            WHERE any(token IN $tokens WHERE blob CONTAINS token)
            RETURN n.id AS id,
                   coalesce(n.title, n.name, n.slug, n.id) AS label,
                   labels(n)[0] AS kind,
                   coalesce(n.summary, n.methodology, n.category, n.name, '') AS text,
                   blob
            LIMIT 50
            """,
            tokens=tokens,
        )
        async for record in result:
            blob = str(record["blob"])
            matched = sum(1 for t in tokens if t in blob)
            score = matched / max(len(tokens), 1)
            hits.append(
                RetrievalHit(
                    id=str(record["id"]),
                    label=str(record["label"]),
                    kind=str(record["kind"]),
                    text=str(record["text"] or record["label"]),
                    score=score,
                    channel="sparse",
                )
            )
    hits.sort(key=lambda h: h.score, reverse=True)
    return hits[:limit]


async def graph_retrieve(question: str, limit: int = 8) -> list[RetrievalHit]:
    """Multi-hop: skills applied in projects, technologies used, person skills."""
    tokens = [t for t in question.lower().split() if len(t) > 2][:6]
    driver = get_neo4j_driver()
    hits: list[RetrievalHit] = []
    async with driver.session() as session:
        result = await session.run(
            """
            MATCH (p:Person)-[:HAS_SKILL]->(s:Skill)-[:APPLIED_IN]->(proj:Project)
            OPTIONAL MATCH (proj)-[:USES_TECH]->(t:Technology)
            WITH p, s, proj, collect(DISTINCT t.name) AS techs
            WHERE size($tokens) = 0 OR any(token IN $tokens WHERE
                toLower(s.name) CONTAINS token OR
                toLower(proj.title) CONTAINS token OR
                toLower(coalesce(proj.summary, '')) CONTAINS token OR
                any(tech IN techs WHERE toLower(tech) CONTAINS token)
            )
            RETURN proj.id AS id,
                   proj.title AS label,
                   'Project' AS kind,
                   coalesce(proj.summary, proj.methodology, '') AS text,
                   s.name AS skill,
                   techs
            LIMIT 40
            """,
            tokens=tokens,
        )
        async for record in result:
            skill = record["skill"]
            techs = record["techs"] or []
            text = (
                f"{record['label']}: {record['text']} "
                f"(skill: {skill}; tech: {', '.join(techs)})"
            ).strip()
            hits.append(
                RetrievalHit(
                    id=f"graph:{record['id']}:{skill}",
                    label=str(record["label"]),
                    kind="Project",
                    text=text,
                    score=1.0,
                    channel="graph",
                )
            )
    # Deduplicate by project id preferring longer text
    by_project: dict[str, RetrievalHit] = {}
    for hit in hits:
        project_id = hit.id.split(":")[1] if hit.id.startswith("graph:") else hit.id
        key = f"project:{project_id}"
        existing = by_project.get(key)
        if existing is None or len(hit.text) > len(existing.text):
            by_project[key] = RetrievalHit(
                id=key,
                label=hit.label,
                kind=hit.kind,
                text=hit.text,
                score=hit.score,
                channel="graph",
            )
    return list(by_project.values())[:limit]


async def hybrid_retrieve(
    question: str,
    limit: int = 6,
    locale: str | None = None,
    *,
    query_vec: list[float] | None = None,
) -> list[RetrievalHit]:
    from app.services.rag.feedback_policy import load_penalty_factors

    dense, sparse, graph = await asyncio.gather(
        dense_retrieve(question, query_vec=query_vec),
        sparse_retrieve(question),
        graph_retrieve(question),
    )
    # Thai UI questions: lean on multilingual dense embeddings (CMS body stays English).
    loc = (locale or "en").lower()
    weights = [0.70, 0.10, 0.20] if loc.startswith("th") else [0.45, 0.25, 0.30]
    fused = weighted_rrf(
        [dense, sparse, graph],
        weights=weights,
    )
    penalties = await load_penalty_factors()
    if penalties:
        adjusted: list[RetrievalHit] = []
        for hit in fused:
            factor = penalties.get(hit.id, 1.0)
            if factor != 1.0:
                adjusted.append(
                    RetrievalHit(
                        id=hit.id,
                        label=hit.label,
                        kind=hit.kind,
                        text=hit.text,
                        score=hit.score * factor,
                        channel=hit.channel,
                    )
                )
            else:
                adjusted.append(hit)
        adjusted.sort(key=lambda h: h.score, reverse=True)
        fused = adjusted
    return fused[:limit]
