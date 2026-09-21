from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import time
from collections.abc import AsyncIterator
from datetime import datetime
from uuid import UUID

from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin
from app.core.rate_limit import (
    allow_chat_request,
    allow_stt_request,
    allow_tts_request,
    chat_rate_limit_detail,
    stt_rate_limit_detail,
    tts_rate_limit_detail,
)
from app.core.metrics import inc_chat_ask, inc_stt, inc_tts, observe_chat_phase
from app.core.semantic_cache import (
    begin_singleflight,
    end_singleflight,
    exact_cache_key,
    flight_wait_seconds,
    lookup_exact_cache,
    lookup_semantic_cache,
    store_semantic_cache,
)
from app.core.settings import get_settings
from app.persistence.postgres.database import get_db
from app.persistence.postgres.models import ChatFeedback, User
from app.services.embeddings.service import embed_text
from app.services.rag.generator import rewrite_question, suggestions_from_sources
from app.services.rag.genkit_bridge import stream_answer_via_backend
from app.services.rag.prompts import PROMPT_VERSION
from app.services.rag.hybrid import hybrid_retrieve
from app.services.stt.gemini import GeminiSttError, gemini_stt_available, transcribe_gemini
from app.services.stt.whisper import whisper_available, transcribe_whisper
from app.services.tts.elevenlabs import (
    elevenlabs_available,
    list_curated_voices,
    synthesize_speech_elevenlabs,
)
from app.services.tts.gemini import synthesize_speech as synthesize_speech_gemini

router = APIRouter(tags=["chat"])
logger = logging.getLogger(__name__)

SttProvider = Literal["gemini", "whisper", "none"]


def _elapsed_ms(started: float) -> int:
    return max(0, int((time.perf_counter() - started) * 1000))


def _timing_fields(embed_ms: int, retrieve_ms: int, generate_ms: int) -> dict[str, int]:
    return {"embedMs": embed_ms, "retrieveMs": retrieve_ms, "generateMs": generate_ms}


def _log_timings(
    *,
    request_id: str | None,
    embed_ms: int,
    retrieve_ms: int,
    generate_ms: int,
    cached: bool,
    locale: str | None = None,
) -> None:
    logger.info(
        "Chat phase timings",
        extra={
            "event": "chat_timings",
            "request_id": request_id,
            "embed_ms": embed_ms,
            "retrieve_ms": retrieve_ms,
            "generate_ms": generate_ms,
            "cached": cached,
        },
    )
    observe_chat_phase("embed", embed_ms / 1000.0)
    observe_chat_phase("retrieve", retrieve_ms / 1000.0)
    observe_chat_phase("generate", generate_ms / 1000.0)
    inc_chat_ask(cached=cached, locale=locale or "en")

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


def _resolve_stt_provider() -> SttProvider:
    if gemini_stt_available():
        return "gemini"
    if whisper_available():
        return "whisper"
    return "none"


@router.get("/chat/stt", response_model=SttStatusOut)
async def chat_stt_status() -> SttStatusOut:
    settings = get_settings()
    provider = _resolve_stt_provider()
    return SttStatusOut(
        available=provider != "none",
        provider=provider,
        maxBytes=settings.stt_max_bytes,
    )


@router.post("/chat/transcribe", response_model=SttTranscriptOut)
async def chat_transcribe(
    request: Request,
    file: UploadFile = File(...),
    locale: Literal["en", "th"] | None = Form(default=None),
) -> SttTranscriptOut:
    provider = _resolve_stt_provider()
    if provider == "none":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Speech-to-text is not configured (set GOOGLE_API_KEY or OPENAI_API_KEY)",
        )

    ip = _client_ip(request)
    request_id = getattr(request.state, "request_id", None)
    allowed, _remaining = await allow_stt_request(ip)
    if not allowed:
        logger.warning(
            "Chat STT rate limit exceeded",
            extra={"request_id": request_id, "client_ip": ip, "event": "chat_stt_rate_limited"},
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=stt_rate_limit_detail(),
            headers={"Retry-After": "60", "X-RateLimit-Remaining": "0"},
        )

    settings = get_settings()
    audio = await file.read()
    if not audio:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty audio upload")
    if len(audio) > settings.stt_max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Audio exceeds {settings.stt_max_bytes} bytes",
        )

    filename = file.filename or "audio.webm"
    try:
        if provider == "gemini":
            text = await transcribe_gemini(
                audio=audio,
                filename=filename,
                content_type=file.content_type,
                language=locale,
            )
            inc_stt(provider="gemini", status="ok")
        else:
            text = await transcribe_whisper(
                audio=audio,
                filename=filename,
                content_type=file.content_type,
                language=locale,
            )
            inc_stt(provider="whisper", status="ok")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except GeminiSttError as exc:
        if whisper_available():
            try:
                text = await transcribe_whisper(
                    audio=audio,
                    filename=filename,
                    content_type=file.content_type,
                    language=locale,
                )
            except Exception:
                logger.warning("Whisper STT fallback failed", exc_info=True)
            else:
                if text.strip():
                    return SttTranscriptOut(text=text, provider="whisper", language=locale)
        logger.warning(
            "Chat STT failed",
            extra={
                "request_id": request_id,
                "client_ip": ip,
                "event": "chat_stt_error",
                "provider": provider,
                "status": exc.status,
            },
        )
        if exc.status == 429:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=stt_rate_limit_detail(),
                headers={"Retry-After": "60"},
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Speech transcription failed",
        ) from exc
    except Exception as exc:  # noqa: BLE001
        logger.exception(
            "Chat STT failed",
            extra={
                "request_id": request_id,
                "client_ip": ip,
                "event": "chat_stt_error",
                "provider": provider,
            },
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Speech transcription failed",
        ) from exc

    return SttTranscriptOut(text=text, provider=provider, language=locale)


@router.post(
    "/chat/feedback",
    status_code=status.HTTP_201_CREATED,
    response_model=ChatFeedbackAck,
)
async def submit_chat_feedback(
    body: ChatFeedbackRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> ChatFeedbackAck:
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
    if body.rating == "down":
        from app.services.rag.feedback_policy import try_acquire_apply_slot, debounced_apply

        if await try_acquire_apply_slot():
            background_tasks.add_task(debounced_apply)
    return ChatFeedbackAck(ok=True, id=str(row.id))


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


@router.post("/admin/chat-feedback/apply", response_model=FeedbackApplyResult)
async def apply_chat_feedback_policy(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_admin),
) -> FeedbackApplyResult:
    from app.services.rag.feedback_policy import apply_feedback_penalties

    return FeedbackApplyResult(**await apply_feedback_penalties(db))


@router.get("/admin/chat-feedback/penalties", response_model=FeedbackPenaltyList)
async def get_chat_feedback_penalties(
    _: User = Depends(get_current_admin),
) -> FeedbackPenaltyList:
    from app.services.rag.feedback_policy import list_top_penalties

    return FeedbackPenaltyList(items=await list_top_penalties())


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
            detail=chat_rate_limit_detail(),
            headers={"Retry-After": "60", "X-RateLimit-Remaining": "0"},
        )

    question = body.question.strip()
    history = [{"role": turn.role, "text": turn.text.strip()} for turn in body.history]
    use_cache = len(history) == 0

    async def event_generator() -> AsyncIterator[str]:
        embed_ms = 0
        retrieve_ms = 0
        generate_ms = 0
        flight_key: str | None = None
        flight_leader = False
        query_vec: list[float] | None = None

        async def replay(cached: dict) -> AsyncIterator[str]:
            answer = str(cached.get("answer") or "")
            sources = cached.get("sources") or []
            _log_timings(
                request_id=request_id,
                embed_ms=embed_ms,
                retrieve_ms=0,
                generate_ms=0,
                cached=True,
                locale=body.locale,
            )
            yield _sse(
                {
                    "type": "meta",
                    "cached": True,
                    "score": cached.get("score"),
                    "sources": sources,
                    "promptVersion": PROMPT_VERSION,
                }
            )
            for i in range(0, len(answer), 28):
                yield _sse({"type": "token", "text": answer[i : i + 28]})
                await asyncio.sleep(0.012)
            yield _sse(
                {
                    "type": "done",
                    "answer": answer,
                    "cached": True,
                    "sources": sources,
                    **_timing_fields(embed_ms, 0, 0),
                }
            )
            chips = suggestions_from_sources(
                sources if isinstance(sources, list) else [],
                body.locale,
            )
            if chips:
                yield _sse({"type": "suggestions", "items": chips})

        try:
            retrieve_question = question
            cached: dict | None = None
            if not use_cache:
                yield _sse({"type": "status", "stage": "retrieving"})
                retrieve_question = await rewrite_question(question, history, body.locale)

            if use_cache:
                yield _sse({"type": "status", "stage": "looking_cache"})
                cached = await lookup_exact_cache(question, body.locale)
                if cached is None:
                    flight_key = exact_cache_key(question, body.locale)
                    flight_leader, fut = await begin_singleflight(flight_key)
                    if not flight_leader:
                        waited = await asyncio.wait_for(asyncio.shield(fut), flight_wait_seconds())
                        if isinstance(waited, dict) and "answer" in waited:
                            cached = waited
                        else:
                            raise RuntimeError("coalesced chat produced no answer")

            if cached is None:
                started = time.perf_counter()
                query_vec = await embed_text(retrieve_question, task_type="RETRIEVAL_QUERY")
                embed_ms = _elapsed_ms(started)
                if use_cache:
                    cached = await lookup_semantic_cache(question, body.locale, query_vec=query_vec)

            if cached is not None:
                if flight_leader and flight_key:
                    end_singleflight(flight_key, cached)
                    flight_leader = False
                async for chunk in replay(cached):
                    yield chunk
                return

            if use_cache:
                yield _sse({"type": "status", "stage": "retrieving"})
            started = time.perf_counter()
            hits = await hybrid_retrieve(retrieve_question, locale=body.locale, query_vec=query_vec)
            retrieve_ms = _elapsed_ms(started)
            # Retrieval is ~100 ms; the next ~2 s is Gemini's first byte. Say so.
            yield _sse({"type": "status", "stage": "generating"})
            final_answer = ""
            final_sources: list = []
            started = time.perf_counter()
            async for event in stream_answer_via_backend(question, hits, body.locale, history=history):
                if event.get("type") == "done":
                    generate_ms = _elapsed_ms(started)
                    final_answer = str(event.get("answer") or "")
                    final_sources = list(event.get("sources") or [])
                    event = {**event, **_timing_fields(embed_ms, retrieve_ms, generate_ms)}
                    _log_timings(
                        request_id=request_id,
                        embed_ms=embed_ms,
                        retrieve_ms=retrieve_ms,
                        generate_ms=generate_ms,
                        cached=False,
                        locale=body.locale,
                    )
                    if use_cache and final_answer and query_vec is not None:
                        try:
                            await store_semantic_cache(
                                question,
                                final_answer,
                                final_sources,
                                body.locale,
                                embedding=query_vec,
                            )
                        except Exception:  # noqa: BLE001
                            logger.exception("Semantic cache store failed")
                    if flight_leader and flight_key:
                        end_singleflight(
                            flight_key,
                            {
                                "answer": final_answer,
                                "sources": final_sources,
                                "score": 1.0,
                            },
                        )
                        flight_leader = False
                yield _sse(event)
            if flight_leader and flight_key:
                end_singleflight(
                    flight_key,
                    {"answer": final_answer, "sources": final_sources, "score": 1.0},
                )
                flight_leader = False
        except Exception as exc:  # noqa: BLE001
            if flight_leader and flight_key:
                end_singleflight(flight_key, error=exc)
                flight_leader = False
            logger.exception(
                "Chat stream failed",
                extra={
                    "request_id": request_id,
                    "client_ip": ip,
                    "event": "chat_stream_error",
                },
            )
            yield _sse(
                {
                    "type": "error",
                    "message": "Chat failed",
                    "detail": "An unexpected error occurred. Please try again.",
                    "requestId": request_id,
                }
            )

    headers = {
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
        "X-RateLimit-Remaining": str(remaining),
    }
    if request_id:
        headers["X-Request-ID"] = str(request_id)
    return StreamingResponse(event_generator(), media_type="text/event-stream", headers=headers)


async def _synthesize_tts(
    text: str,
    locale: str,
    *,
    voice_id: str | None = None,
    prefer: str | None = None,
) -> tuple[bytes | None, str, str]:
    """Resolve TTS bytes, media type, and provider label (gemini | elevenlabs)."""
    settings = get_settings()
    mode = (settings.tts_provider or "auto").strip().lower()
    sticky = (prefer or "").strip().lower()

    async def _gemini() -> tuple[bytes | None, str, str]:
        wav = await synthesize_speech_gemini(text, locale)
        return wav, "audio/wav", "gemini"

    async def _elevenlabs() -> tuple[bytes | None, str, str]:
        result = await synthesize_speech_elevenlabs(text, locale, voice_id=voice_id)
        if not result:
            return None, "audio/mpeg", "elevenlabs"
        audio, mime = result
        return audio, mime, "elevenlabs"

    order: list[str]
    if mode == "gemini":
        order = ["gemini"]
    elif mode == "elevenlabs":
        order = ["elevenlabs"]
    elif sticky in ("gemini", "elevenlabs"):
        # Same Speak turn: stay on the first successful backend only (no mid-answer swap).
        order = [sticky]
    else:
        order = ["gemini", "elevenlabs"]

    last_provider = order[-1]
    for name in order:
        last_provider = name
        if name == "gemini":
            audio, mime, provider = await _gemini()
        else:
            audio, mime, provider = await _elevenlabs()
        if audio:
            return audio, mime, provider
    return None, "audio/wav", last_provider


@router.get("/chat/tts", response_model=TtsStatusOut)
async def chat_tts_status() -> TtsStatusOut:
    """Which TTS providers are configured and curated ElevenLabs voices."""
    settings = get_settings()
    providers: list[Literal["gemini", "elevenlabs"]] = []
    if settings.google_api_key.strip():
        providers.append("gemini")
    if elevenlabs_available():
        providers.append("elevenlabs")
    voices = [TtsVoiceOut(**v) for v in list_curated_voices()] if elevenlabs_available() else []
    return TtsStatusOut(
        providers=providers,
        voices=voices,
        defaultVoiceId=(settings.elevenlabs_voice_id.strip() or None) if elevenlabs_available() else None,
    )


@router.post("/chat/tts")
async def chat_tts(body: TtsRequest, request: Request) -> Response:
    """Speak a sentence that GraphRAG already wrote. Does not answer the question."""
    ip = _client_ip(request)
    allowed, remaining = await allow_tts_request(ip)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=tts_rate_limit_detail(),
            headers={"Retry-After": "60"},
        )
    audio, media_type, provider = await _synthesize_tts(
        body.text,
        body.locale,
        voice_id=body.voiceId,
        prefer=body.provider,
    )
    if not audio:
        inc_tts(provider=provider, status="unavailable")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Speech is unavailable")
    inc_tts(provider=provider, status="ok")
    return Response(
        content=audio,
        media_type=media_type,
        headers={
            "Cache-Control": "no-store",
            "X-RateLimit-Remaining": str(remaining),
            "X-TTS-Provider": provider,
        },
    )
