"""Embedding providers: Google gemini-embedding-001 when keyed, else local hashing."""

from __future__ import annotations

import logging

from app.core.http_client import get_http_client
from app.core.settings import get_settings
from app.services.embeddings.local import cosine_similarity, embed_text as embed_text_local

logger = logging.getLogger(__name__)

GOOGLE_EMBEDDING_MODEL = "gemini-embedding-001"
GOOGLE_EMBEDDING_DIM = 768
LOCAL_EMBEDDING_DIM = 64


def embedding_provider() -> str:
    settings = get_settings()
    provider = (settings.embedding_provider or "auto").strip().lower()
    if provider == "local":
        return "local"
    from app.services.ai_core.flags import ai_core_enabled

    has_google_path = bool(settings.google_api_key) or ai_core_enabled()
    if provider == "google":
        return "google" if has_google_path else "local"
    # auto
    return "google" if has_google_path else "local"


def embedding_dimensions() -> int:
    """Vector size for the active provider (must match Neo4j vector index)."""
    return GOOGLE_EMBEDDING_DIM if embedding_provider() == "google" else LOCAL_EMBEDDING_DIM


async def embed_text(
    text: str,
    *,
    task_type: str = "RETRIEVAL_DOCUMENT",
) -> list[float]:
    """Embed a single string with the configured provider."""
    vectors = await embed_texts([text], task_type=task_type)
    return vectors[0]


async def embed_texts(
    texts: list[str],
    *,
    task_type: str = "RETRIEVAL_DOCUMENT",
) -> list[list[float]]:
    if not texts:
        return []
    from app.services.ai_core.flags import ai_core_enabled

    if ai_core_enabled():
        from app.services.ai_core.flags import ai_core_direct_fallback

        try:
            return await _embed_via_core(texts, task_type=task_type)
        except Exception:
            settings = get_settings()
            if not (ai_core_direct_fallback() and settings.google_api_key):
                raise
            # Same model and 768-d as the core's Google path, so the Neo4j index stays valid.
            logger.warning("AI core embeddings unavailable; using direct Google embeddings")
            return await _embed_google(texts, task_type=task_type)

    provider = embedding_provider()
    if provider == "google":
        try:
            return await _embed_google(texts, task_type=task_type)
        except Exception as exc:  # noqa: BLE001
            # Do not write 64-d local vectors into a 768-d Neo4j index under provider=google.
            logger.exception("Google embeddings failed; refusing local fallback for google provider")
            raise RuntimeError(
                "Google embeddings failed; refusing local 64-d fallback while provider is google"
            ) from exc
    return [embed_text_local(t) for t in texts]


async def _embed_via_core(
    texts: list[str],
    *,
    task_type: str = "RETRIEVAL_DOCUMENT",
) -> list[list[float]]:
    from app.services.ai_core.client import get_ai_core_client

    settings = get_settings()
    want_google = embedding_provider() == "google"
    try:
        data = await get_ai_core_client().embed(texts, task_type=task_type)
    except Exception as exc:  # noqa: BLE001
        if want_google or (settings.embedding_provider or "").strip().lower() == "google":
            logger.exception("AI core embeddings failed; refusing local fallback for google provider")
            raise RuntimeError(
                "Google embeddings failed; refusing local 64-d fallback while provider is google"
            ) from exc
        raise
    provider = str(data.get("provider") or "")
    dims = int(data.get("dims") or 0)
    vectors = data.get("vectors") or []
    if want_google and (provider == "local" or dims == LOCAL_EMBEDDING_DIM):
        raise RuntimeError(
            "Google embeddings failed; refusing local 64-d fallback while provider is google"
        )
    if len(vectors) != len(texts):
        raise RuntimeError(f"Expected {len(texts)} embeddings, got {len(vectors)}")
    return [[float(v) for v in row] for row in vectors]


async def _embed_google(
    texts: list[str],
    *,
    task_type: str = "RETRIEVAL_DOCUMENT",
) -> list[list[float]]:
    settings = get_settings()
    api_key = settings.google_api_key
    model = settings.embedding_model or GOOGLE_EMBEDDING_MODEL
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:batchEmbedContents"
    # batchEmbedContents expects requests[] each with model + content
    resolved_task = task_type if task_type in {"RETRIEVAL_DOCUMENT", "RETRIEVAL_QUERY"} else "RETRIEVAL_DOCUMENT"
    payload = {
        "requests": [
            {
                "model": f"models/{model}",
                "content": {"parts": [{"text": text or " "}]},
                "taskType": resolved_task,
                # Keep 768-d to match existing Neo4j vector indexes.
                "outputDimensionality": GOOGLE_EMBEDDING_DIM,
            }
            for text in texts
        ]
    }
    client = get_http_client()
    response = await client.post(
        url,
        json=payload,
        headers={"x-goog-api-key": api_key},
        timeout=60.0,
    )
    response.raise_for_status()
    data = response.json()

    embeddings = data.get("embeddings") or []
    if len(embeddings) != len(texts):
        raise RuntimeError(f"Expected {len(texts)} embeddings, got {len(embeddings)}")

    vectors: list[list[float]] = []
    for item in embeddings:
        values = item.get("values") or []
        if not values:
            raise RuntimeError("Empty embedding vector from Google API")
        vectors.append([float(v) for v in values])
    return vectors


__all__ = [
    "cosine_similarity",
    "embed_text",
    "embed_texts",
    "embed_text_local",
    "embedding_dimensions",
    "embedding_provider",
    "GOOGLE_EMBEDDING_DIM",
    "GOOGLE_EMBEDDING_MODEL",
    "LOCAL_EMBEDDING_DIM",
]
