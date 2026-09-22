from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

SttProvider = Literal["gemini", "whisper", "none"]


class ChatHistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=2000)


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    locale: Literal["en", "th"] | None = Field(
        default=None,
        description="UI locale — guides reply language (en|th). Defaults to English.",
    )
    history: list[ChatHistoryTurn] = Field(
        default_factory=list,
        max_length=6,
        description="Prior turns (newest last). Skips semantic cache when non-empty.",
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


class ChatFeedbackAck(BaseModel):
    ok: bool
    id: str


class PenalizedSource(BaseModel):
    id: str
    downs: int


class FeedbackPenaltyList(BaseModel):
    items: list[PenalizedSource]


class FeedbackApplyResult(BaseModel):
    ok: bool
    downVotes: int
    penalizedSources: int
    top: list[PenalizedSource]


class SttStatusOut(BaseModel):
    available: bool
    provider: SttProvider
    maxBytes: int


class TtsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    locale: Literal["en", "th"] = "en"
    voiceId: str | None = Field(
        default=None,
        max_length=64,
        description="Optional ElevenLabs voice id when that provider is used.",
    )
    provider: Literal["gemini", "elevenlabs"] | None = Field(
        default=None,
        description="Stick to one backend for this clip (Speak session consistency).",
    )


class TtsVoiceOut(BaseModel):
    id: str
    label: str
    locale: str = "en"


class TtsStatusOut(BaseModel):
    providers: list[Literal["gemini", "elevenlabs"]]
    voices: list[TtsVoiceOut]
    defaultVoiceId: str | None = None


class SttTranscriptOut(BaseModel):
    text: str
    provider: Literal["gemini", "whisper"]
    language: Literal["en", "th"] | None = None
