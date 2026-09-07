"""Cosine similarity helpers for demo admin face login (JSONB descriptors)."""

from __future__ import annotations

import math


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if len(a) != len(b) or not a:
        return 0.0
    dot = 0.0
    na = 0.0
    nb = 0.0
    for x, y in zip(a, b, strict=True):
        dot += x * y
        na += x * x
        nb += y * y
    if na <= 0.0 or nb <= 0.0:
        return 0.0
    return dot / (math.sqrt(na) * math.sqrt(nb))


def is_face_match(probe: list[float], gallery: list[float], threshold: float) -> bool:
    return cosine_similarity(probe, gallery) >= threshold
