from __future__ import annotations

import hashlib
import json
import logging
from collections.abc import AsyncIterator
from datetime import datetime
from uuid import UUID

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin
from app.core.rate_limit import allow_chat_request
from app.core.semantic_cache import lookup_semantic_cache, store_semantic_cache
from app.persistence.postgres.database import get_db
from app.persistence.postgres.models import ChatFeedback, User
from app.services.rag.generator import stream_answer
from app.services.rag.hybrid import hybrid_retrieve

router = APIRouter(tags=["chat"])
logger = logging.getLogger(__name__)


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    locale: Literal["en", "th"] | None = Field(
        default=None,
        description="UI locale — guides reply language (en|th). Defaults to English.",
    )


class ChatFeedbackRequest(BaseModel):
    messageId: str = Field(min_length=8, max_length=64)
    rating: str = Field(pattern="^(up|down)$")
    question: str = Field(default="", max_length=2000)
    answerSnippet: str = Field(default="", max_length=4000)
    sources: list = Field(default_factory=list)
    comment: str | None = Field(default=None, max_length=1000)


class ChatFeedbackOut(BaseModel):
    id: UUID
    messageId: str
    rating: str
    question: str
    answerSnippet: str
    createdAt: datetime


class ChatFeedbackListResponse(BaseModel):
    items: list[ChatFeedbackOut]
    total: int


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "unknown"


def _ip_hash(ip: str) -> str:
    return hashlib.sha256(ip.encode("utf-8")).hexdigest()[:32]


def _sse(data: dict) -> str:
    return f"data: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post("/chat/feedback", status_code=status.HTTP_201_CREATED)
async def submit_chat_feedback(
    body: ChatFeedbackRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> dict:
    row = ChatFeedback(
        message_id=body.messageId,
        rating=body.rating,
        question=body.question.strip()[:2000],
        answer_snippet=body.answerSnippet.strip()[:4000],
        sources=body.sources[:20],
        comment=(body.comment or "").strip()[:1000] or None,
        client_ip_hash=_ip_hash(_client_ip(request)),
    )
    db.add(row)
    await db.commit()
    return {"ok": True, "id": str(row.id)}


@router.get("/admin/chat-feedback", response_model=ChatFeedbackListResponse)
async def list_chat_feedback(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> ChatFeedbackListResponse:
    result = await db.execute(select(ChatFeedback).order_by(ChatFeedback.created_at.desc()).limit(50))
    rows = list(result.scalars().all())
    return ChatFeedbackListResponse(
        items=[
            ChatFeedbackOut(
                id=r.id,
                messageId=r.message_id,
                rating=r.rating,
                question=r.question,
                answerSnippet=r.answer_snippet,
                createdAt=r.created_at,
            )
            for r in rows
        ],
        total=len(rows),
    )


@router.post("/admin/chat-feedback/apply")
async def apply_chat_feedback_policy(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> dict:
    from app.services.rag.feedback_policy import apply_feedback_penalties

    return await apply_feedback_penalties(db)


@router.get("/admin/chat-feedback/penalties")
async def get_chat_feedback_penalties(
    _: User = Depends(get_current_admin),
) -> dict:
    from app.services.rag.feedback_policy import list_top_penalties

    return {"items": await list_top_penalties()}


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
            async for event in stream_answer(question, hits, body.locale):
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
