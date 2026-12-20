from __future__ import annotations

import hashlib
import json
import logging
from collections.abc import AsyncIterator
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import Response, StreamingResponse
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
from app.core.metrics import inc_stt, inc_tts
from app.core.settings import get_settings
from app.persistence.postgres.database import get_db
from app.persistence.postgres.models import ChatFeedback, User
from app.schemas.chat import (
    ChatFeedbackAck,
    ChatFeedbackListResponse,
    ChatFeedbackOut,
    ChatFeedbackRequest,
    ChatRequest,
    FeedbackApplyResult,
    FeedbackPenaltyList,
    SttProvider,
    SttStatusOut,
    SttTranscriptOut,
    TtsRequest,
    TtsStatusOut,
    TtsVoiceOut,
)
from app.services.ai_core.flags import ai_core_direct_fallback, ai_core_enabled
from app.services.chat.stream import iter_chat_events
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
    if ai_core_enabled():
        # Core prefers Gemini then Whisper; surface as gemini for status chrome.
        return "gemini"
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
            detail="Speech-to-text is not configured (set GOOGLE_API_KEY, OPENAI_API_KEY, or AI_CORE_*)",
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
    if ai_core_enabled():
        try:
            from app.services.ai_core.client import get_ai_core_client

            data = await get_ai_core_client().stt(
                audio,
                filename=filename,
                content_type=file.content_type or "audio/webm",
                language=locale,
                provider="auto",
            )
            used: SttProvider = "whisper" if data.get("provider") == "whisper" else "gemini"
            inc_stt(provider=used, status="ok")
            return SttTranscriptOut(text=str(data.get("text") or ""), provider=used, language=locale)
        except Exception as exc:  # noqa: BLE001
            logger.exception(
                "Chat STT via AI core failed",
                extra={"request_id": request_id, "client_ip": ip, "event": "chat_stt_error"},
            )
            direct: SttProvider | None = None
            if ai_core_direct_fallback():
                if gemini_stt_available():
                    direct = "gemini"
                elif whisper_available():
                    direct = "whisper"
            if direct is None:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Speech transcription failed",
                ) from exc
            provider = direct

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

    async def event_generator() -> AsyncIterator[str]:
        async for event in iter_chat_events(
            question=question,
            history=history,
            locale=body.locale,
            request_id=str(request_id) if request_id else None,
            client_ip=ip,
        ):
            yield _sse(event)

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
    if ai_core_enabled():
        try:
            from app.services.ai_core.client import get_ai_core_client

            sticky = (prefer or "").strip().lower() or None
            if sticky not in ("gemini", "elevenlabs"):
                sticky = None
            audio, mime, provider = await get_ai_core_client().tts(
                text,
                locale=locale,
                provider=sticky,
                voice_id=voice_id,
            )
            if audio:
                return audio, mime, provider or "gemini"
        except Exception:
            logger.warning("AI core TTS failed", exc_info=True)
        if not ai_core_direct_fallback():
            return None, "audio/wav", "gemini"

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
    if settings.google_api_key.strip() or ai_core_enabled():
        providers.append("gemini")
    if elevenlabs_available() or ai_core_enabled():
        # Core may expose ElevenLabs; keep curated list only when local key is set.
        if elevenlabs_available() and "elevenlabs" not in providers:
            providers.append("elevenlabs")
        elif ai_core_enabled() and "elevenlabs" not in providers:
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
