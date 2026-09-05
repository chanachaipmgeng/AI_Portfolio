from __future__ import annotations

import json
from collections.abc import AsyncIterator

from fastapi import APIRouter, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.core.rate_limit import allow_chat_request
from app.core.semantic_cache import lookup_semantic_cache, store_semantic_cache
from app.services.rag.generator import stream_answer
from app.services.rag.hybrid import hybrid_retrieve

router = APIRouter(tags=["chat"])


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
    allowed, remaining = await allow_chat_request(ip)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded: max 5 chat requests per minute per IP",
            headers={"Retry-After": "60", "X-RateLimit-Remaining": "0"},
        )

    question = body.question.strip()
    cached = await lookup_semantic_cache(question)

    async def event_generator() -> AsyncIterator[str]:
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

    headers = {
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
        "X-RateLimit-Remaining": str(remaining),
    }
    return StreamingResponse(event_generator(), media_type="text/event-stream", headers=headers)
