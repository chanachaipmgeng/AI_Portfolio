from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.services.chat.threads import append_turns, load_thread, new_thread_id, save_thread

router = APIRouter(prefix="/chat/threads", tags=["chat"])


class ThreadTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=2000)
    ts: float | None = None


class ThreadCreateResponse(BaseModel):
    threadId: str


class ThreadResponse(BaseModel):
    threadId: str
    turns: list[ThreadTurn]


class ThreadReplaceBody(BaseModel):
    turns: list[ThreadTurn] = Field(default_factory=list, max_length=40)


class ThreadAppendBody(BaseModel):
    turns: list[ThreadTurn] = Field(min_length=1, max_length=8)


@router.post("", response_model=ThreadCreateResponse, status_code=status.HTTP_201_CREATED)
async def create_thread() -> ThreadCreateResponse:
    thread_id = new_thread_id()
    await save_thread(thread_id, [])
    return ThreadCreateResponse(threadId=thread_id)


@router.get("/{thread_id}", response_model=ThreadResponse)
async def get_thread(thread_id: str) -> ThreadResponse:
    turns = await load_thread(thread_id)
    return ThreadResponse(
        threadId=thread_id,
        turns=[ThreadTurn(**t) for t in turns],
    )


@router.put("/{thread_id}", response_model=ThreadResponse)
async def replace_thread(thread_id: str, body: ThreadReplaceBody) -> ThreadResponse:
    payload: list[dict[str, Any]] = [t.model_dump() for t in body.turns]
    ok = await save_thread(thread_id, payload)
    if not ok:
        raise HTTPException(status_code=503, detail="Thread store unavailable")
    turns = await load_thread(thread_id)
    return ThreadResponse(threadId=thread_id, turns=[ThreadTurn(**t) for t in turns])


@router.post("/{thread_id}/append", response_model=ThreadResponse)
async def append_thread(thread_id: str, body: ThreadAppendBody) -> ThreadResponse:
    merged = await append_turns(thread_id, [t.model_dump() for t in body.turns])
    return ThreadResponse(threadId=thread_id, turns=[ThreadTurn(**t) for t in merged])
