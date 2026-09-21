"""Suggestion parsing and fallback chips — no Gemini."""

import json

from app.services.rag.generator import (
    _build_contents,
    _fallback_suggestions,
    _parse_suggestions,
    build_grounded_fallback,
    suggestions_from_sources,
)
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
    assert all(len(item) <= 72 for item in en + th)
    assert len(en) <= 3
    assert len(th) <= 3


def test_fallback_when_sources_empty() -> None:
    chips = suggestions_from_sources([], "en")
    assert chips == ["Biggest architecture trade-off?"]


def test_parse_clips_long_suggestion() -> None:
    long = "How did you combine Neo4j vectors with Gemini embeddings and Redis semantic cache at production scale?"
    parsed = _parse_suggestions(json.dumps([long]))
    assert parsed
    assert len(parsed[0]) <= 72


def test_grounded_fallback_stays_conversational() -> None:
    hits = [_hit("Project", "GraphRAG"), _hit("Skill", "Neo4j")]
    hits[0] = RetrievalHit(
        id="p1",
        label="GraphRAG",
        kind="Project",
        text="Hybrid retrieve with Neo4j vectors.",
        score=1.0,
        channel="graph",
    )
    en = build_grounded_fallback("How does GraphRAG work?", hits, "en")
    th = build_grounded_fallback("GraphRAG ทำงานอย่างไร", hits, "th")
    assert "Closest match" in en
    assert "ใกล้คำถามที่สุดในกราฟ" in th
    assert en.count("\n") == 0
    assert th.count("\n") == 0


def test_thai_context_uses_thai_kind_tags() -> None:
    hits = [_hit("Project", "GraphRAG"), _hit("Skill", "Neo4j")]
    th = _build_contents("GraphRAG ทำงานอย่างไร", hits, [], "th")
    en = _build_contents("How does GraphRAG work?", hits, [], "en")
    prompt = th[0]["parts"][0]["text"]
    assert "[โปรเจกต์] GraphRAG:" in prompt
    assert "[ทักษะ] Neo4j:" in prompt
    assert "[Project]" not in prompt
    assert "ตอบเป็นภาษาพูดธรรมชาติ ให้ประโยคจบครบ" in prompt
    assert "[Project] GraphRAG:" in en[0]["parts"][0]["text"]
