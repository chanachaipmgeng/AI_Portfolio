"""Per-entry semantic cache decisions — no Redis."""

from app.core.semantic_cache import cache_entry_score


def test_locale_and_provider_gate() -> None:
    entry = {
        "provider": "google",
        "locale": "en",
        "question": "How does retrieval work here?",
        "embedding": [1.0, 0.0],
    }
    assert (
        cache_entry_score(
            entry,
            question="How does retrieval work here?",
            locale="th",
            provider="google",
            query_vec=[1.0, 0.0],
            threshold=0.92,
        )
        is None
    )
    assert (
        cache_entry_score(
            entry,
            question="How does retrieval work here?",
            locale="en",
            provider="local",
            query_vec=[1.0, 0.0],
            threshold=0.92,
        )
        is None
    )


def test_exact_question_beats_low_cosine() -> None:
    entry = {
        "provider": "google",
        "locale": "en",
        "question": "How does retrieval work here?",
        "embedding": [0.0, 1.0],
    }
    score = cache_entry_score(
        entry,
        question="how does retrieval work here?",
        locale="en",
        provider="google",
        query_vec=[1.0, 0.0],
        threshold=0.99,
    )
    assert score == 1.0


def test_cosine_must_clear_threshold() -> None:
    entry = {
        "provider": "local",
        "locale": "th",
        "question": "another question entirely",
        "embedding": [1.0, 0.0],
    }
    hit = cache_entry_score(
        entry,
        question="unrelated wording",
        locale="th",
        provider="local",
        query_vec=[1.0, 0.0],
        threshold=0.92,
    )
    miss = cache_entry_score(
        entry,
        question="unrelated wording",
        locale="th",
        provider="local",
        query_vec=[0.0, 1.0],
        threshold=0.92,
    )
    assert hit is not None and hit >= 0.92
    assert miss is None
