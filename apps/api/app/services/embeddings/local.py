"""Deterministic local embeddings for Phase 3 sync (no external API required)."""

from __future__ import annotations

import hashlib
import math
import re


_TOKEN_RE = re.compile(r"[a-z0-9]+", re.IGNORECASE)


def embed_text(text: str, dimensions: int = 64) -> list[float]:
    """Hashing trick embedding — stable, offline, good enough for sync/cache plumbing."""
    vector = [0.0] * dimensions
    tokens = _TOKEN_RE.findall(text.lower())
    if not tokens:
        return vector

    for token in tokens:
        digest = hashlib.sha256(token.encode("utf-8")).digest()
        index = int.from_bytes(digest[:4], "big") % dimensions
        sign = 1.0 if digest[4] % 2 == 0 else -1.0
        vector[index] += sign

    norm = math.sqrt(sum(v * v for v in vector))
    if norm == 0:
        return vector
    return [v / norm for v in vector]
