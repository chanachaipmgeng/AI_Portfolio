"""Pure fusion tests — no Neo4j, Redis, or Gemini."""

from app.services.rag.feedback_policy import canonical_source_id
from app.services.rag.hybrid import WRRF_WEIGHTS_EN, WRRF_WEIGHTS_TH, RetrievalHit, weighted_rrf


def _hit(source_id: str, label: str = "GraphRAG") -> RetrievalHit:
    return RetrievalHit(
        id=source_id,
        label=label,
        kind="Project",
        text="grounding",
        score=1.0,
        channel="dense",
    )


def test_fulltext_query_escapes_lucene_and_drops_short_tokens() -> None:
    from app.services.rag.hybrid import fulltext_query

    assert fulltext_query("a neo4j graph") == "neo4j OR graph"
    assert fulltext_query("ok") == ""
    assert fulltext_query("use (rag) please") == r"use OR \(rag\) OR please"


def test_weighted_rrf_merges_shared_canonical_id() -> None:
    fused = weighted_rrf(
        [[_hit("abc")], [_hit("abc")], []],
        WRRF_WEIGHTS_EN,
    )
    assert [hit.id for hit in fused] == ["abc"]


def test_project_prefix_and_dense_uuid_do_not_double_count() -> None:
    dense_id = "11111111-1111-1111-1111-111111111111"
    graph_id = canonical_source_id(f"project:{dense_id}")
    assert graph_id == dense_id
    assert canonical_source_id(f"graph:{dense_id}:Angular") == dense_id
    fused = weighted_rrf(
        [[_hit(dense_id)], [], [_hit(graph_id)]],
        WRRF_WEIGHTS_EN,
    )
    assert len(fused) == 1
    assert fused[0].id == dense_id


def test_skill_and_person_ids_are_unchanged() -> None:
    assert canonical_source_id("skill-angular") == "skill-angular"
    assert canonical_source_id("portfolio-person") == "portfolio-person"


def test_locale_weight_lists() -> None:
    assert WRRF_WEIGHTS_TH == [0.70, 0.10, 0.20]
    assert WRRF_WEIGHTS_EN == [0.45, 0.25, 0.30]


def test_apply_rerank_order_keeps_unlisted_hits() -> None:
    from app.services.rag.hybrid import apply_rerank_order

    hits = [_hit("a", "A"), _hit("b", "B"), _hit("c", "C")]
    ordered = apply_rerank_order(hits, ["c", "missing", "a"])
    assert [hit.id for hit in ordered] == ["c", "a", "b"]
