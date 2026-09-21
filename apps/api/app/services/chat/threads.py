"""Anonymous Redis-backed chat thread persistence (24h TTL)."""

from __future__ import annotations

import json
import logging
import uuid
from typing import Any

from app.core.redis_client import get_redis

logger = logging.getLogger(__name__)

_KEY_PREFIX = "chat:thread:"
_TTL_SECONDS = 24 * 3600
_MAX_TURNS = 40


def _key(thread_id: str) -> str:
    return f"{_KEY_PREFIX}{thread_id}"


def new_thread_id() -> str:
    return str(uuid.uuid4())


async def load_thread(thread_id: str) -> list[dict[str, Any]]:
    if not thread_id or len(thread_id) > 64:
        return []
    try:
        raw = await get_redis().get(_key(thread_id))
    except Exception:  # noqa: BLE001
        logger.exception("Failed to load chat thread %s", thread_id)
        return []
    if not raw:
        return []
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return []
    if not isinstance(data, list):
        return []
    out: list[dict[str, Any]] = []
    for item in data[-_MAX_TURNS:]:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        text = item.get("text")
        if role in ("user", "assistant") and isinstance(text, str) and text.strip():
            out.append(
                {
                    "role": role,
                    "text": text.strip()[:2000],
                    "ts": item.get("ts"),
                }
            )
    return out


async def save_thread(thread_id: str, turns: list[dict[str, Any]]) -> bool:
    if not thread_id or len(thread_id) > 64:
        return False
    trimmed = turns[-_MAX_TURNS:]
    try:
        client = get_redis()
        await client.set(
            _key(thread_id),
            json.dumps(trimmed, ensure_ascii=False),
            ex=_TTL_SECONDS,
        )
        return True
    except Exception:  # noqa: BLE001
        logger.exception("Failed to save chat thread %s", thread_id)
        return False


async def append_turns(thread_id: str, turns: list[dict[str, Any]]) -> list[dict[str, Any]]:
    existing = await load_thread(thread_id)
    merged = existing + [
        {
            "role": t["role"],
            "text": str(t["text"]).strip()[:2000],
            "ts": t.get("ts"),
        }
        for t in turns
        if t.get("role") in ("user", "assistant") and str(t.get("text") or "").strip()
    ]
    await save_thread(thread_id, merged)
    return merged[-_MAX_TURNS:]
