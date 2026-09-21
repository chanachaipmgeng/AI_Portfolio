"""Prompt registry helpers — no Gemini."""

from app.services.rag.prompts import (
    PROMPT_VERSION,
    parse_rerank_ids,
    standalone_question,
    system_instruction,
)


def test_prompt_version_is_stable() -> None:
    assert PROMPT_VERSION == "v4"
    assert "live Q&A" in system_instruction("en")
    assert "พูดจริง" in system_instruction("th")
    assert "โปรเจกต์" in system_instruction("th")
    assert "4–8" in system_instruction("en")
    assert "4–8" in system_instruction("th")
    assert "ตัดกลางคำ" in system_instruction("th")
    assert "never truncate" in system_instruction("en")


def test_standalone_question_keeps_first_line() -> None:
    assert standalone_question("Angular Signals in the portfolio\nextra", "raw") == (
        "Angular Signals in the portfolio"
    )


def test_standalone_question_rejects_empty_or_huge() -> None:
    assert standalone_question("", "raw question") == "raw question"
    assert standalone_question("x" * 600, "raw question") == "raw question"
    assert standalone_question("```\nok query\n```", "raw") == "ok query"


def test_parse_rerank_ids_from_json_and_fenced() -> None:
    assert parse_rerank_ids('["b", "a"]') == ["b", "a"]
    assert parse_rerank_ids('```json\n["only"]\n```') == ["only"]
    assert parse_rerank_ids("not json") == []
