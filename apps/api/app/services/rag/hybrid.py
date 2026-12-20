from __future__ import annotations

import asyncio
import logging
import re
from dataclasses import dataclass
from typing import Any

from app.persistence.neo4j.client import get_neo4j_driver
from app.persistence.neo4j.indexes import FULLTEXT_INDEX, PROJECT_VECTOR_INDEX, SKILL_VECTOR_INDEX
from app.services.embeddings.service import cosine_similarity, embed_text
from app.services.rag.feedback_policy import canonical_source_id
from app.services.rag.grounding_text import project_text_from_neo4j_props
from app.services.rag.prompts import RERANK_TIMEOUT_S, RERANK_TOP_K, parse_rerank_ids, rerank_user_prompt

WRRF_WEIGHTS_EN = [0.45, 0.25, 0.30]
WRRF_WEIGHTS_TH = [0.70, 0.10, 0.20]

logger = logging.getLogger(__name__)


def _hit_text_from_record(record: Any, *, kind: str) -> str:
    if kind == "Project":
        return project_text_from_neo4j_props(
            {
                "contextText": record.get("contextText"),
                "summary": record.get("summary"),
                "methodology": record.get("methodology"),
                "problemContext": record.get("problemContext"),
                "roleScope": record.get("roleScope"),
                "lessonsLearned": record.get("lessonsLearned"),
                "quantifiedText": record.get("quantifiedText"),
            }
        ) or str(record.get("label") or "")
    if kind == "Person":
        ctx = str(record.get("contextText") or "").strip()
        if ctx:
            return ctx
        return str(record.get("text") or record.get("label") or "")
    # Skill / Technology
    return str(
        record.get("text")
        or record.get("category")
        or record.get("label")
        or ""
    )


@dataclass
class RetrievalHit:
    id: str
    label: str
    kind: str
    text: str
    score: float
    channel: str
    slug: str | None = None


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
            # Keep the richest text snippet; carry project slug when available.
            if len(hit.text) > len(entry["hit"].text):
                entry["hit"] = hit
            kept = entry["hit"]
            if hit.slug and not kept.slug:
                entry["hit"] = RetrievalHit(
                    id=kept.id,
                    label=kept.label,
                    kind=kept.kind,
                    text=kept.text,
                    score=kept.score,
                    channel=kept.channel,
                    slug=hit.slug,
                )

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
                slug=hit.slug,
            )
        )
    return results


async def dense_retrieve(
    question: str,
    limit: int = 10,
    *,
    query_vec: list[float] | None = None,
) -> list[RetrievalHit]:
    # Prefer caller-supplied query_vec (Ask embeds once). Embed only for standalone callers.
    vec = query_vec if query_vec is not None else await embed_text(question, task_type="RETRIEVAL_QUERY")
    from app.core.settings import get_settings

    backend = (get_settings().dense_backend or "neo4j").strip().lower()
    if backend == "pgvector":
        from app.services.rag.pgvector_dense import pgvector_dense_retrieve

        pg_hits = await pgvector_dense_retrieve(vec, limit=limit)
        if pg_hits:
            return pg_hits
        logger.info("pgvector dense empty or unavailable; falling back to Neo4j")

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
    """ANN via Neo4j vector indexes. Project and Skill queries run together."""
    per_index = max(limit, 4)
    groups = await asyncio.gather(
        _query_vector_index(PROJECT_VECTOR_INDEX, query_vec, per_index),
        _query_vector_index(SKILL_VECTOR_INDEX, query_vec, per_index),
    )
    hits = [hit for group in groups for hit in group]
    hits.sort(key=lambda h: h.score, reverse=True)
    return hits[:limit]


async def _query_vector_index(index_name: str, query_vec: list[float], k: int) -> list[RetrievalHit]:
    driver = get_neo4j_driver()
    hits: list[RetrievalHit] = []
    async with driver.session() as session:
        result = await session.run(
            """
            CALL db.index.vector.queryNodes($index_name, $k, $embedding)
            YIELD node, score
            RETURN node.id AS id,
                   coalesce(node.title, node.name, node.slug, node.id) AS label,
                   labels(node)[0] AS kind,
                   node.slug AS slug,
                   node.summary AS summary,
                   node.methodology AS methodology,
                   node.problemContext AS problemContext,
                   node.roleScope AS roleScope,
                   node.lessonsLearned AS lessonsLearned,
                   node.quantifiedText AS quantifiedText,
                   node.contextText AS contextText,
                   coalesce(node.category, node.name, '') AS text,
                   score AS score
            """,
            index_name=index_name,
            k=k,
            embedding=query_vec,
        )
        async for record in result:
            kind = str(record["kind"])
            slug = record.get("slug")
            hits.append(
                RetrievalHit(
                    id=str(record["id"]),
                    label=str(record["label"]),
                    kind=kind,
                    text=_hit_text_from_record(record, kind=kind),
                    score=float(record["score"]),
                    channel="dense",
                    slug=str(slug) if slug else None,
                )
            )
    return hits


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
                   n.slug AS slug,
                   n.summary AS summary,
                   n.methodology AS methodology,
                   n.problemContext AS problemContext,
                   n.roleScope AS roleScope,
                   n.lessonsLearned AS lessonsLearned,
                   n.quantifiedText AS quantifiedText,
                   n.contextText AS contextText,
                   coalesce(n.category, n.name, '') AS text,
                   n.embedding AS embedding
            """
        )
        async for record in result:
            embedding = record["embedding"]
            if not embedding:
                continue
            score = cosine_similarity(query_vec, [float(v) for v in embedding])
            kind = str(record["kind"])
            slug = record.get("slug")
            hits.append(
                RetrievalHit(
                    id=str(record["id"]),
                    label=str(record["label"]),
                    kind=kind,
                    text=_hit_text_from_record(record, kind=kind),
                    score=score,
                    channel="dense",
                    slug=str(slug) if slug else None,
                )
            )
    hits.sort(key=lambda h: h.score, reverse=True)
    return hits[:limit]


_LUCENE_SPECIAL = re.compile(r'([+\-!(){}\[\]^"~*?:\\/])')


def sparse_tokens(question: str) -> list[str]:
    return [token for token in question.lower().split() if len(token) > 2][:8]


def fulltext_query(question: str) -> str:
    """Lucene OR query. English tokens only; no Thai tokenizer."""
    parts: list[str] = []
    for token in sparse_tokens(question):
        escaped = _LUCENE_SPECIAL.sub(r"\\\1", token)
        if escaped:
            parts.append(escaped)
    return " OR ".join(parts)


async def sparse_retrieve(question: str, limit: int = 10) -> list[RetrievalHit]:
    query = fulltext_query(question)
    if not query:
        return []
    try:
        return await _sparse_fulltext(query, limit=limit)
    except Exception:  # noqa: BLE001
        logger.info("Fulltext sparse retrieve unavailable; falling back to CONTAINS")
    return await _sparse_contains(question, limit=limit)


async def _sparse_fulltext(query: str, *, limit: int) -> list[RetrievalHit]:
    driver = get_neo4j_driver()
    hits: list[RetrievalHit] = []
    async with driver.session() as session:
        result = await session.run(
            """
            CALL db.index.fulltext.queryNodes($index_name, $q)
            YIELD node, score
            WITH node, score
            WHERE node:Project OR node:Skill OR node:Technology OR node:Person
            RETURN node.id AS id,
                   coalesce(node.title, node.name, node.slug, node.id) AS label,
                   labels(node)[0] AS kind,
                   node.slug AS slug,
                   node.summary AS summary,
                   node.methodology AS methodology,
                   node.problemContext AS problemContext,
                   node.roleScope AS roleScope,
                   node.lessonsLearned AS lessonsLearned,
                   node.quantifiedText AS quantifiedText,
                   node.contextText AS contextText,
                   coalesce(node.category, node.name, node.headline, '') AS text,
                   score AS score
            LIMIT $limit
            """,
            index_name=FULLTEXT_INDEX,
            q=query,
            limit=limit,
        )
        async for record in result:
            kind = str(record["kind"])
            slug = record.get("slug")
            hits.append(
                RetrievalHit(
                    id=str(record["id"]),
                    label=str(record["label"]),
                    kind=kind,
                    text=_hit_text_from_record(record, kind=kind),
                    score=float(record["score"]),
                    channel="sparse",
                    slug=str(slug) if kind == "Project" and slug else None,
                )
            )
    hits.sort(key=lambda h: h.score, reverse=True)
    return hits[:limit]


async def _sparse_contains(question: str, limit: int = 10) -> list[RetrievalHit]:
    tokens = sparse_tokens(question)
    if not tokens:
        return []
    driver = get_neo4j_driver()
    hits: list[RetrievalHit] = []
    async with driver.session() as session:
        result = await session.run(
            """
            MATCH (n)
            WHERE n:Project OR n:Skill OR n:Technology OR n:Person
            WITH n,
                 toLower(
                   coalesce(n.title, '') + ' ' + coalesce(n.name, '') + ' ' +
                   coalesce(n.summary, '') + ' ' + coalesce(n.methodology, '') + ' ' +
                   coalesce(n.problemContext, '') + ' ' + coalesce(n.roleScope, '') + ' ' +
                   coalesce(n.lessonsLearned, '') + ' ' + coalesce(n.quantifiedText, '') + ' ' +
                   coalesce(n.contextText, '') + ' ' + coalesce(n.experience, '') + ' ' +
                   coalesce(n.headline, '') + ' ' + coalesce(n.about, '') + ' ' +
                   coalesce(n.slug, '')
                 ) AS blob
            WHERE any(token IN $tokens WHERE blob CONTAINS token)
            RETURN n.id AS id,
                   coalesce(n.title, n.name, n.slug, n.id) AS label,
                   labels(n)[0] AS kind,
                   n.slug AS slug,
                   n.summary AS summary,
                   n.methodology AS methodology,
                   n.problemContext AS problemContext,
                   n.roleScope AS roleScope,
                   n.lessonsLearned AS lessonsLearned,
                   n.quantifiedText AS quantifiedText,
                   n.contextText AS contextText,
                   coalesce(n.category, n.name, n.headline, '') AS text,
                   blob
            LIMIT 50
            """,
            tokens=tokens,
        )
        async for record in result:
            blob = str(record["blob"])
            matched = sum(1 for t in tokens if t in blob)
            score = matched / max(len(tokens), 1)
            kind = str(record["kind"])
            slug = record.get("slug")
            hits.append(
                RetrievalHit(
                    id=str(record["id"]),
                    label=str(record["label"]),
                    kind=kind,
                    text=_hit_text_from_record(record, kind=kind),
                    score=score,
                    channel="sparse",
                    slug=str(slug) if kind == "Project" and slug else None,
                )
            )
    hits.sort(key=lambda h: h.score, reverse=True)
    return hits[:limit]


async def graph_retrieve(question: str, limit: int = 10) -> list[RetrievalHit]:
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
                toLower(coalesce(proj.contextText, '')) CONTAINS token OR
                any(tech IN techs WHERE toLower(tech) CONTAINS token)
            )
            RETURN proj.id AS id,
                   proj.title AS label,
                   'Project' AS kind,
                   proj.slug AS slug,
                   proj.summary AS summary,
                   proj.methodology AS methodology,
                   proj.problemContext AS problemContext,
                   proj.roleScope AS roleScope,
                   proj.lessonsLearned AS lessonsLearned,
                   proj.quantifiedText AS quantifiedText,
                   proj.contextText AS contextText,
                   s.name AS skill,
                   techs
            LIMIT 40
            """,
            tokens=tokens,
        )
        async for record in result:
            skill = record["skill"]
            techs = record["techs"] or []
            base = _hit_text_from_record(record, kind="Project")
            text = (
                f"{base} (skill: {skill}; tech: {', '.join(techs)})"
            ).strip()
            slug = record.get("slug")
            hits.append(
                RetrievalHit(
                    id=f"graph:{record['id']}:{skill}",
                    label=str(record["label"]),
                    kind="Project",
                    text=text,
                    score=1.0,
                    channel="graph",
                    slug=str(slug) if slug else None,
                )
            )
    # Deduplicate by project id preferring longer text
    by_project: dict[str, RetrievalHit] = {}
    for hit in hits:
        project_id = canonical_source_id(hit.id)
        existing = by_project.get(project_id)
        if existing is None or len(hit.text) > len(existing.text):
            by_project[project_id] = RetrievalHit(
                id=project_id,
                label=hit.label,
                kind=hit.kind,
                text=hit.text,
                score=hit.score,
                channel="graph",
                slug=hit.slug or (existing.slug if existing else None),
            )
        elif hit.slug and existing and not existing.slug:
            by_project[project_id] = RetrievalHit(
                id=existing.id,
                label=existing.label,
                kind=existing.kind,
                text=existing.text,
                score=existing.score,
                channel=existing.channel,
                slug=hit.slug,
            )
    return list(by_project.values())[:limit]


async def person_profile_hit() -> RetrievalHit | None:
    """Always-available Person grounding for career / bio questions."""
    driver = get_neo4j_driver()
    async with driver.session() as session:
        result = await session.run(
            """
            MATCH (p:Person {id: 'portfolio-person'})
            RETURN p.id AS id,
                   coalesce(p.name, 'Person') AS label,
                   'Person' AS kind,
                   p.contextText AS contextText,
                   p.headline AS headline
            LIMIT 1
            """
        )
        record = await result.single()
        if record is None:
            return None
        text = _hit_text_from_record(record, kind="Person")
        if not text.strip():
            return None
        return RetrievalHit(
            id=str(record["id"]),
            label=str(record["label"]),
            kind="Person",
            text=text,
            score=0.55,
            channel="profile",
        )


async def hybrid_retrieve(
    question: str,
    limit: int = 8,
    locale: str | None = None,
    *,
    query_vec: list[float] | None = None,
) -> list[RetrievalHit]:
    """Fuse dense/sparse/graph channels. Ask should pass query_vec from a single RETRIEVAL_QUERY embed."""
    from app.services.rag.feedback_policy import canonical_source_id, factor_for_source, load_penalty_factors

    dense, sparse, graph, person = await asyncio.gather(
        dense_retrieve(question, query_vec=query_vec),
        sparse_retrieve(question),
        graph_retrieve(question),
        person_profile_hit(),
    )
    # Thai UI questions: lean on multilingual dense embeddings (CMS body stays English).
    loc = (locale or "en").lower()
    weights = WRRF_WEIGHTS_TH if loc.startswith("th") else WRRF_WEIGHTS_EN
    fused = weighted_rrf(
        [dense, sparse, graph],
        weights=weights,
    )
    penalties = await load_penalty_factors()
    if penalties:
        adjusted: list[RetrievalHit] = []
        for hit in fused:
            factor = factor_for_source(penalties, hit.id)
            if factor != 1.0:
                adjusted.append(
                    RetrievalHit(
                        id=hit.id,
                        label=hit.label,
                        kind=hit.kind,
                        text=hit.text,
                        score=hit.score * factor,
                        channel=hit.channel,
                        slug=hit.slug,
                    )
                )
            else:
                adjusted.append(hit)
        adjusted.sort(key=lambda h: h.score, reverse=True)
        fused = adjusted

    head = fused[:RERANK_TOP_K]
    tail = fused[RERANK_TOP_K:]
    fused = await rerank_hits(question, head) + tail

    # Keep Person bio in context so career questions stay grounded.
    if person is not None:
        others = [h for h in fused if h.kind != "Person" and h.id != person.id]
        fused = [person, *others]

    return fused[:limit]


def apply_rerank_order(hits: list[RetrievalHit], ordered_ids: list[str]) -> list[RetrievalHit]:
    """Listwise order. Unknown ids are ignored; anything the model skipped stays in WRRF order."""
    by_id = {hit.id: hit for hit in hits}
    seen: set[str] = set()
    ordered: list[RetrievalHit] = []
    for sid in ordered_ids:
        hit = by_id.get(sid)
        if hit is None or sid in seen:
            continue
        ordered.append(hit)
        seen.add(sid)
    for hit in hits:
        if hit.id not in seen:
            ordered.append(hit)
    return ordered


async def rerank_hits(question: str, hits: list[RetrievalHit]) -> list[RetrievalHit]:
    """Gemini listwise rerank. No-op unless RAG_RERANK=1; WRRF order on timeout."""
    from app.core.settings import get_settings
    from app.services.gemini_models import gemini_complete

    if len(hits) < 2:
        return hits
    settings = get_settings()
    from app.services.ai_core.flags import ai_core_enabled

    if not settings.rag_rerank:
        return hits
    if not settings.google_api_key and not ai_core_enabled():
        return hits
    prompt = rerank_user_prompt(
        question,
        [(hit.id, f"{hit.kind}: {hit.label}", hit.text) for hit in hits[:RERANK_TOP_K]],
    )
    try:
        raw = await asyncio.wait_for(
            gemini_complete(prompt, max_output_tokens=200, temperature=0.0),
            timeout=RERANK_TIMEOUT_S,
        )
    except TimeoutError:
        logger.info("rerank timed out; keeping WRRF order")
        return hits
    ordered_ids = parse_rerank_ids(raw)
    if not ordered_ids:
        logger.info("rerank returned no ids; keeping WRRF order")
        return hits
    logger.info("rerank applied ids=%s", len(ordered_ids))
    return apply_rerank_order(hits, ordered_ids)
