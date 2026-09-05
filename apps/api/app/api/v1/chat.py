from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator

from fastapi import APIRouter, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.core.rate_limit import allow_chat_request
from app.core.semantic_cache import lookup_semantic_cache, store_semantic_cache
from app.services.rag.generator import stream_answer
from app.services.rag.hybrid import hybrid_retrieve

router = APIRouter(tags=["chat"])
logger = logging.getLogger(__name__)


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "unknown"


def _sse(data: dict) -> str:
    return f"data: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post("/chat/stream")
async def chat_stream(body: ChatRequest, request: Request) -> StreamingResponse:
    ip = _client_ip(request)
    request_id = getattr(request.state, "request_id", None)
    allowed, remaining = await allow_chat_request(ip)
    if not allowed:
        logger.warning(
            "Chat rate limit exceeded",
            extra={
                "request_id": request_id,
                "client_ip": ip,
                "event": "chat_rate_limited",
            },
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded: max 5 chat requests per minute per IP",
            headers={"Retry-After": "60", "X-RateLimit-Remaining": "0"},
        )

    question = body.question.strip()
    cached = await lookup_semantic_cache(question)

    async def event_generator() -> AsyncIterator[str]:
        try:
            if cached:
                answer = str(cached.get("answer") or "")
                sources = cached.get("sources") or []
                yield _sse(
                    {
                        "type": "meta",
                        "cached": True,
                        "score": cached.get("score"),
                        "sources": sources,
                    }
                )
                chunk = 28
                for i in range(0, len(answer), chunk):
                    yield _sse({"type": "token", "text": answer[i : i + chunk]})
                yield _sse({"type": "done", "answer": answer, "cached": True, "sources": sources})
                return

            hits = await hybrid_retrieve(question)
            final_answer = ""
            final_sources: list = []
            async for event in stream_answer(question, hits):
                if event.get("type") == "done":
                    final_answer = str(event.get("answer") or "")
                    final_sources = list(event.get("sources") or [])
                yield _sse(event)

            if final_answer:
                await store_semantic_cache(question, final_answer, final_sources)
        except Exception as exc:  # noqa: BLE001
            logger.exception(
                "Chat stream failed",
                extra={
                    "request_id": request_id,
                    "client_ip": ip,
                    "event": "chat_stream_error",
                },
            )
            yield _sse({"type": "error", "message": "Chat failed", "detail": str(exc)})

    headers = {
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
        "X-RateLimit-Remaining": str(remaining),
    }
    if request_id:
        headers["X-Request-ID"] = str(request_id)
    return StreamingResponse(event_generator(), media_type="text/event-stream", headers=headers)
