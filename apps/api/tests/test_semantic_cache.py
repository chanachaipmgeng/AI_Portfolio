"""Per-entry semantic cache decisions — no Redis."""

from app.core.semantic_cache import cache_entry_score


def test_locale_and_provider_gate() -> None:
    entry = {
        "provider": "google",
        "locale": "en",
        "question": "How does retrieval work here?",
        "embedding": [1.0, 0.0],
        "promptVersion": "v4",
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
        "promptVersion": "v4",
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
        "promptVersion": "v4",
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


def test_exact_cache_key_changes_with_locale() -> None:
    from app.core.semantic_cache import exact_cache_key

    en = exact_cache_key("How does retrieval work?", "en", "local")
    th = exact_cache_key("How does retrieval work?", "th", "local")
    again = exact_cache_key("  how does retrieval work? ", "en", "local")
    assert en == again
    assert en != th


def test_old_prompt_version_does_not_hit() -> None:
    entry = {
        "provider": "google",
        "locale": "en",
        "question": "How does retrieval work here?",
        "embedding": [1.0, 0.0],
        "promptVersion": "v1",
    }
    assert (
        cache_entry_score(
            entry,
            question="How does retrieval work here?",
            locale="en",
            provider="google",
            query_vec=[1.0, 0.0],
            threshold=0.92,
        )
        is None
    )


def test_exact_cache_key_includes_prompt_version() -> None:
    from app.core.semantic_cache import exact_cache_key
    from app.services.rag.prompts import PROMPT_VERSION

    key = exact_cache_key("How does retrieval work?", "en", "local")
    assert PROMPT_VERSION == "v4"
    other = exact_cache_key("How does retrieval work?", "en", "google")
    assert key != other


def test_singleflight_runs_the_leader_once() -> None:
    import asyncio

    from app.core.semantic_cache import begin_singleflight, end_singleflight

    async def run() -> int:
        calls = 0

        async def once() -> str:
            nonlocal calls
            leader, fut = await begin_singleflight("same-question")
            if not leader:
                return await fut
            calls += 1
            await asyncio.sleep(0.02)
            end_singleflight("same-question", "only-once")
            return "only-once"

        first, second = await asyncio.gather(once(), once())
        assert first == "only-once"
        assert second == "only-once"
        return calls

    assert asyncio.run(run()) == 1
