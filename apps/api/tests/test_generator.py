"""Suggestion parsing and fallback chips — no Gemini."""

from app.services.rag.generator import _fallback_suggestions, _parse_suggestions, suggestions_from_sources
from app.services.rag.hybrid import RetrievalHit


def _hit(kind: str, label: str) -> RetrievalHit:
    return RetrievalHit(id=label, label=label, kind=kind, text="", score=1.0, channel="graph")


def test_parse_json_array_drops_junk() -> None:
    raw = '["Walk through the role in GraphRAG", "no", "{broken", "Where was Angular applied?"]'
    parsed = _parse_suggestions(raw)
    assert "Walk through the role in GraphRAG" in parsed
    assert "Where was Angular applied?" in parsed
    assert "no" not in parsed
    assert all("{" not in item for item in parsed)


def test_parse_fenced_json() -> None:
    raw = '```json\n["What architecture trade-offs matter most?"]\n```'
    assert _parse_suggestions(raw) == ["What architecture trade-offs matter most?"]


def test_fallback_suggestions_en_and_th() -> None:
    hits = [_hit("Project", "GraphRAG"), _hit("Skill", "Neo4j")]
    en = _fallback_suggestions(hits, "en")
    th = _fallback_suggestions(hits, "th")
    assert any("GraphRAG" in item for item in en)
    assert any("Neo4j" in item for item in en)
    assert any("GraphRAG" in item for item in th)
    assert any("trade-off" in item for item in th)
    assert len(en) <= 3
    assert len(th) <= 3


def test_fallback_when_sources_empty() -> None:
    chips = suggestions_from_sources([], "en")
    assert chips == ["What architecture trade-offs matter most?"]
