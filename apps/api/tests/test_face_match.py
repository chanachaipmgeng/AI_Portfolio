"""Unit tests for demo face cosine match."""

import pytest

from app.services.auth.face_match import cosine_similarity, is_face_match


def test_cosine_identical() -> None:
    v = [0.1, 0.2, 0.3, 0.4]
    assert cosine_similarity(v, v) == pytest.approx(1.0)
    assert is_face_match(v, v, 0.99)


def test_cosine_orthogonal() -> None:
    assert cosine_similarity([1.0, 0.0], [0.0, 1.0]) == 0.0
    assert not is_face_match([1.0, 0.0], [0.0, 1.0], 0.55)


def test_cosine_length_mismatch() -> None:
    assert cosine_similarity([1.0, 0.0], [1.0]) == 0.0
