"""Rate-limit copy and penalty math — no Redis, no FastAPI app."""

from types import SimpleNamespace

from app.core.rate_limit import chat_rate_limit_detail, stt_rate_limit_detail
from app.services.rag.feedback_policy import MIN_SCORE_FACTOR, factor_for_source, penalty_factor


def test_chat_rate_limit_detail_uses_settings(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.core.rate_limit.get_settings",
        lambda: SimpleNamespace(chat_rate_limit_per_minute=7, stt_rate_limit_per_minute=11),
    )
    assert chat_rate_limit_detail() == "Rate limit exceeded: max 7 chat requests per minute per IP"
    assert "max 11" in stt_rate_limit_detail()


def test_penalty_factor_floor() -> None:
    assert penalty_factor(0) == 1.0
    assert penalty_factor(1) == 0.82
    assert penalty_factor(20) == MIN_SCORE_FACTOR
    legacy = {"project:abc": 0.5}
    assert factor_for_source(legacy, "abc") == 0.5
    assert factor_for_source(legacy, "project:abc") == 0.5
