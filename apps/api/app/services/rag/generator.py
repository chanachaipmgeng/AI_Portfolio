from __future__ import annotations

import asyncio
import json
import logging
import re
from collections.abc import AsyncIterator
from typing import Any, Literal

import httpx

from app.core.http_client import get_http_client
from app.core.settings import get_settings
from app.services.gemini_models import (
    COOLDOWN_RATE_LIMITED_S,
    COOLDOWN_SERVER_ERROR_S,
    COOLDOWN_STALLED_S,
    gemini_complete,
    gemini_light_cascade,
    gemini_model_cascade,
    gemini_text,
    generation_config,
    mark_unavailable,
    without_thinking,
)
from app.services.rag.hybrid import RetrievalHit
from app.services.rag.prompts import (
    PROMPT_VERSION,
    REWRITE_TIMEOUT_S,
    rewrite_user_prompt,
    standalone_question,
    system_instruction,
)

logger = logging.getLogger(__name__)

ChatLocale = Literal["en", "th"]
HistoryTurn = dict[str, str]
# Seconds to wait for a model's first byte before cascading. Flash models answer in ~2 s with
# minimal thinking; anything past this is an upstream tail and the next model is faster.
STREAM_FIRST_BYTE_S = 10.0
# Conversational turn, not a case-study dump. Thai needs more tokens per character.
ANSWER_MAX_OUTPUT_TOKENS = 900
SUGGESTION_MAX_CHARS = 72


def _normalize_locale(locale: str | None) -> ChatLocale:
    if locale and locale.lower().startswith("th"):
        return "th"
    return "en"


def _system_instruction(locale: ChatLocale) -> str:
    return system_instruction(locale)


def _sources_payload(hits: list[RetrievalHit]) -> list[dict[str, Any]]:
    payload: list[dict[str, Any]] = []
    for hit in hits:
        item: dict[str, Any] = {
            "id": hit.id,
            "label": hit.label,
            "kind": hit.kind,
            "score": round(hit.score, 4),
            "channel": hit.channel,
            "snippet": _preview_snippet(hit.text),
        }
        if hit.kind == "Project" and hit.slug:
            item["slug"] = hit.slug
        payload.append(item)
    return payload


def _preview_snippet(text: str, limit: int = 160) -> str:
    cleaned = " ".join((text or "").split())
    if len(cleaned) <= limit:
        return cleaned
    return cleaned[: limit - 1].rstrip() + "…"


def _hit_blurb(hit: RetrievalHit, limit: int = 420) -> str:
    text = (hit.text or "").strip().replace("\n", " ")
    if len(text) > limit:
        text = text[: limit - 1].rstrip() + "…"
    return text


def build_grounded_fallback(
    question: str,
    hits: list[RetrievalHit],
    locale: str | None = None,
) -> str:
    lang = _normalize_locale(locale)
    if not hits:
        if lang == "th":
            return (
                "ไม่พบโหนดประสบการณ์ที่ตรงกับคำถามในกราฟความรู้ "
                "ลองถามเกี่ยวกับทักษะ โปรเจกต์ การตัดสินใจสถาปัตยกรรม หรือเทคโนโลยีในพอร์ตโฟลิโอ"
            )
        return (
            "I could not find matching experience nodes in the knowledge graph for that question. "
            "Try asking about skills, projects, architecture trade-offs, or technologies in the portfolio."
        )

    person = next((h for h in hits if h.kind == "Person"), None)
    projects = [h for h in hits if h.kind == "Project"][:3]
    skills = [h for h in hits if h.kind == "Skill"][:4]
    shown = {h.id for h in projects}
    shown.update(h.id for h in skills)
    if person is not None:
        shown.add(person.id)
    other = [h for h in hits if h.id not in shown][:2]

    lead = projects[0] if projects else (skills[0] if skills else (person or (other[0] if other else hits[0])))
    extra = [h.label for h in (*projects[1:2], *skills[:2], *other[:1]) if h.id != lead.id]
    if lang == "th":
        bits = [f"ใกล้คำถามที่สุดในกราฟคือ {lead.label} — {_hit_blurb(lead, 140)}"]
        if extra:
            bits.append("เกี่ยวด้วย " + " กับ ".join(extra))
        bits.append("ถามต่อได้ถ้าอยากเจาะจุดไหน")
        return " ".join(bits)

    bits = [f"Closest match in the graph: {lead.label} ({_hit_blurb(lead, 140)})"]
    if extra:
        bits.append("Also related: " + ", ".join(extra) + ".")
    bits.append("Ask a follow-up if you want one thread in more detail.")
    return " ".join(bits)


def _normalize_history(history: list[HistoryTurn] | None) -> list[HistoryTurn]:
    if not history:
        return []
    cleaned: list[HistoryTurn] = []
    for turn in history[-6:]:
        role = (turn.get("role") or "").strip().lower()
        text = (turn.get("text") or "").strip()
        if role not in ("user", "assistant") or not text:
            continue
        cleaned.append({"role": role, "text": text[:1500]})
    return cleaned


_KIND_TH = {
    "Project": "โปรเจกต์",
    "Skill": "ทักษะ",
    "Person": "โปรไฟล์",
    "Technology": "เทคโนโลยี",
}


def _kind_tag(kind: str, locale: ChatLocale) -> str:
    if locale == "th":
        return _KIND_TH.get(kind, kind)
    return kind


def _build_contents(
    question: str,
    hits: list[RetrievalHit],
    history: list[HistoryTurn],
    locale: ChatLocale = "en",
) -> list[dict[str, Any]]:
    # Truncate densified contextText for the LLM prompt (full text stays in Neo4j for retrieve).
    parts: list[str] = []
    for h in hits:
        if h.kind == "Person":
            blurb = _hit_blurb(h, 480)
        elif h.kind == "Project":
            blurb = _hit_blurb(h, 520)
        else:
            blurb = _hit_blurb(h, 220)
        parts.append(f"[{_kind_tag(h.kind, locale)}] {h.label}: {blurb}")
    context = "\n\n".join(parts) or "No graph context."
    contents: list[dict[str, Any]] = []
    for turn in history:
        contents.append(
            {
                "role": "user" if turn["role"] == "user" else "model",
                "parts": [{"text": turn["text"]}],
            }
        )
    contents.append(
        {
            "role": "user",
            "parts": [
                {
                    "text": (
                        f"Context:\n{context}\n\nQuestion: {question}\n\n"
                        + (
                            "ตอบเป็นภาษาพูดธรรมชาติ ให้ประโยคจบครบ ตอบเฉพาะคำถามนี้"
                            if locale == "th"
                            else "Reply in a conversational turn. Finish every sentence. Answer only this question."
                        )
                    )
                }
            ],
        }
    )
    return contents


def _fallback_suggestions(hits: list[RetrievalHit], locale: ChatLocale) -> list[str]:
    projects = [h.label for h in hits if h.kind == "Project"][:2]
    skills = [h.label for h in hits if h.kind == "Skill"][:2]
    if locale == "th":
        out: list[str] = []
        if projects:
            out.append(f"บทบาทใน {projects[0]}?")
        if skills:
            out.append(f"{skills[0]} ใช้ที่ไหน?")
        out.append("trade-off สำคัญที่สุด?")
        return out[:3]
    out = []
    if projects:
        out.append(f"Role in {projects[0]}?")
    if skills:
        out.append(f"Where was {skills[0]} used?")
    out.append("Biggest architecture trade-off?")
    return out[:3]


async def rewrite_question(
    question: str,
    history: list[HistoryTurn] | None,
    locale: str | None = None,
) -> str:
    """Standalone search query when history is set. Raw question on timeout or no key."""
    del locale  # the rewrite prompt asks for the query only, in the question's language
    turns = [turn for turn in (history or []) if (turn.get("text") or "").strip()]
    if not turns:
        return question
    try:
        raw = await asyncio.wait_for(
            gemini_complete(
                rewrite_user_prompt(question, turns),
                max_output_tokens=120,
                temperature=0.0,
            ),
            timeout=REWRITE_TIMEOUT_S,
        )
    except TimeoutError:
        logger.info("query rewrite timed out; using raw question")
        return question
    rewritten = standalone_question(raw, question)
    if rewritten != question:
        logger.info("query rewrite applied chars=%s", len(rewritten))
    return rewritten


def suggestions_from_sources(sources: list[dict[str, Any]] | None, locale: str | None) -> list[str]:
    """Follow-ups from a cached source list — no extra model call."""
    hits: list[RetrievalHit] = []
    for source in sources or []:
        if not isinstance(source, dict):
            continue
        hits.append(
            RetrievalHit(
                id=str(source.get("id") or ""),
                label=str(source.get("label") or ""),
                kind=str(source.get("kind") or ""),
                text="",
                score=0.0,
                channel=str(source.get("channel") or "cache"),
            )
        )
    return _fallback_suggestions(hits, _normalize_locale(locale))


async def suggest_followups(
    question: str,
    answer: str,
    hits: list[RetrievalHit],
    locale: str | None = None,
) -> list[str]:
    lang = _normalize_locale(locale)
    settings = get_settings()
    if not settings.google_api_key:
        return _fallback_suggestions(hits, lang)

    labels = ", ".join(f"{h.kind}:{h.label}" for h in hits[:6]) or "portfolio"
    prompt = (
        "Suggest 3 follow-up questions a recruiter would ask next, each under 12 words. "
        "Continue one thread from the answer — do not restart the topic. "
        f"Reply language: {'Thai' if lang == 'th' else 'English'}. "
        "Return ONLY a JSON array of 3 strings. No markdown.\n"
        f"Sources: {labels}\n"
        f"Q: {question[:400]}\n"
        f"A: {answer[:400]}"
    )
    body = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": generation_config(temperature=0.4, maxOutputTokens=220),
    }
    client = get_http_client()
    # Chips are a side call: lite cascade keeps them off the answer model's RPM bucket.
    for candidate in gemini_light_cascade():
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}"
            f":generateContent"
        )
        payload = body
        for _attempt in range(2):
            try:
                response = await client.post(
                    url,
                    json=payload,
                    headers={"x-goog-api-key": settings.google_api_key},
                    timeout=20.0,
                )
            except httpx.HTTPError:
                break
            if response.status_code == 400 and (plain := without_thinking(payload)) is not None:
                payload = plain
                continue
            if response.status_code == 429:
                mark_unavailable(candidate, COOLDOWN_RATE_LIMITED_S, reason="429")
                break
            if response.status_code >= 500:
                mark_unavailable(candidate, COOLDOWN_SERVER_ERROR_S, reason=str(response.status_code))
                break
            if response.status_code >= 400:
                break
            try:
                data = response.json()
            except json.JSONDecodeError:
                break
            suggestions = _parse_suggestions(gemini_text(data))
            if suggestions:
                return suggestions
            break
    return _fallback_suggestions(hits, lang)


def _clean_suggestion(item: object) -> str | None:
    raw = str(item).strip()
    if any(ch in raw for ch in "[]{}`"):
        return None
    if raw.count('"') % 2 == 1:
        return None
    text = re.sub(r"^[\-\*\d\.\)\s]+", "", raw).strip()
    text = text.strip("\"'` ,")
    if len(text) < 8:
        return None
    if len(text) > SUGGESTION_MAX_CHARS:
        clipped = text[: SUGGESTION_MAX_CHARS].rsplit(" ", 1)[0].rstrip("?.!,;:")
        text = f"{clipped}?" if clipped else text[:SUGGESTION_MAX_CHARS]
    return text


def _take_suggestions(items: list[object]) -> list[str]:
    out: list[str] = []
    for item in items:
        cleaned = _clean_suggestion(item)
        if cleaned and cleaned not in out:
            out.append(cleaned)
        if len(out) == 3:
            break
    return out


def _parse_suggestions(raw: str) -> list[str]:
    text = (raw or "").strip()
    if not text:
        return []
    text = re.sub(r"```(?:json)?", "", text, flags=re.IGNORECASE).replace("```", "").strip()

    def from_json(blob: str) -> list[str]:
        try:
            data = json.loads(blob)
        except json.JSONDecodeError:
            return []
        if isinstance(data, list):
            return _take_suggestions(data)
        return []

    parsed = from_json(text)
    if parsed:
        return parsed

    match = re.search(r"\[[\s\S]*\]", text)
    if match:
        parsed = from_json(match.group(0))
        if parsed:
            return parsed
        quoted = re.findall(r'"([^"\n]{8,})"', match.group(0))
        parsed = _take_suggestions(quoted)
        if parsed:
            return parsed

    quoted = re.findall(r'"([^"\n]{8,})"', text)
    parsed = _take_suggestions(quoted)
    if parsed:
        return parsed

    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return _take_suggestions(lines)


async def stream_answer(
    question: str,
    hits: list[RetrievalHit],
    locale: str | None = None,
    history: list[HistoryTurn] | None = None,
) -> AsyncIterator[dict[str, Any]]:
    lang = _normalize_locale(locale)
    sources = _sources_payload(hits)
    turns = _normalize_history(history)
    yield {"type": "meta", "cached": False, "sources": sources, "promptVersion": PROMPT_VERSION}

    settings = get_settings()
    from app.services.ai_core.flags import ai_core_enabled

    if ai_core_enabled() or settings.google_api_key:
        async for event in _stream_gemini(
            question,
            hits,
            settings.google_api_key,
            settings.gemini_model,
            lang,
            turns,
        ):
            yield event
        return

    answer = build_grounded_fallback(question, hits, lang)
    chunk_size = 24
    for i in range(0, len(answer), chunk_size):
        yield {"type": "token", "text": answer[i : i + chunk_size]}
        await asyncio.sleep(0.012)
    yield {"type": "done", "answer": answer, "cached": False, "sources": sources}
    suggestions = _fallback_suggestions(hits, lang)
    if suggestions:
        yield {"type": "suggestions", "items": suggestions}


def _contents_to_messages(contents: list[dict[str, Any]]) -> list[dict[str, str]]:
    """Flatten Gemini contents parts into ai-core message objects."""
    messages: list[dict[str, str]] = []
    for item in contents:
        role = "assistant" if item.get("role") == "model" else "user"
        texts = [
            str(part.get("text") or "")
            for part in (item.get("parts") or [])
            if part.get("text")
        ]
        text = "".join(texts).strip()
        if text:
            messages.append({"role": role, "content": text})
    return messages


async def _stream_gemini_via_core(
    question: str,
    hits: list[RetrievalHit],
    model: str,
    locale: ChatLocale,
    history: list[HistoryTurn] | None,
    *,
    allow_direct: bool = False,
) -> AsyncIterator[dict[str, Any]]:
    """Stream through ai-core. With ``allow_direct``, a core that produced no tokens yields
    ``{"type": "core_unavailable"}`` so the caller can stream from Gemini directly instead."""
    from app.services.ai_core.client import get_ai_core_client

    system = _system_instruction(locale)
    messages = _contents_to_messages(_build_contents(question, hits, history or [], locale))
    answer_parts: list[str] = []
    completed = False
    try:
        async for evt in get_ai_core_client().stream(
            messages,
            system=system,
            mode="answer",
            temperature=0.35,
            max_output_tokens=ANSWER_MAX_OUTPUT_TOKENS,
            model=model or None,
        ):
            name = evt.get("event")
            data = evt.get("data") or {}
            if name == "token":
                text = str(data.get("text") or "")
                if text:
                    answer_parts.append(text)
                    yield {"type": "token", "text": text}
            elif name == "done":
                completed = True
            elif name == "error":
                logger.warning("AI core stream error: %s", data)
                break
    except Exception:
        logger.warning("AI core stream failed", exc_info=True)

    if completed or answer_parts:
        answer = "".join(answer_parts).strip() or build_grounded_fallback(question, hits, locale)
        yield {
            "type": "done",
            "answer": answer,
            "cached": False,
            "sources": _sources_payload(hits),
        }
        try:
            suggestions = await asyncio.wait_for(
                suggest_followups(question, answer, hits, locale),
                timeout=3.5,
            )
        except TimeoutError:
            suggestions = _fallback_suggestions(hits, locale)
        if suggestions:
            yield {"type": "suggestions", "items": suggestions}
        return

    if allow_direct:
        yield {"type": "core_unavailable"}
        return

    fallback = build_grounded_fallback(question, hits, locale)
    for i in range(0, len(fallback), 24):
        yield {"type": "token", "text": fallback[i : i + 24]}
        await asyncio.sleep(0.012)
    yield {
        "type": "done",
        "answer": fallback,
        "cached": False,
        "sources": _sources_payload(hits),
    }
    suggestions = _fallback_suggestions(hits, locale)
    if suggestions:
        yield {"type": "suggestions", "items": suggestions}


async def _stream_gemini(
    question: str,
    hits: list[RetrievalHit],
    api_key: str,
    model: str,
    locale: ChatLocale = "en",
    history: list[HistoryTurn] | None = None,
) -> AsyncIterator[dict[str, Any]]:
    from app.services.ai_core.flags import ai_core_direct_fallback, ai_core_enabled

    if ai_core_enabled():
        allow_direct = ai_core_direct_fallback() and bool(api_key)
        core_down = False
        async for event in _stream_gemini_via_core(
            question, hits, model, locale, history, allow_direct=allow_direct
        ):
            if event.get("type") == "core_unavailable":
                core_down = True
                break
            yield event
        if not core_down:
            return
        logger.warning("AI core answer stream unavailable; streaming from Gemini directly")

    # Minimal thinking: grounded QA gains nothing from deliberation and loses ~2.3 s of
    # time-to-first-token on gemini-3.6-flash (measured 4.0 s → 1.7 s).
    body = {
        "systemInstruction": {"parts": [{"text": _system_instruction(locale)}]},
        "contents": _build_contents(question, hits, history or [], locale),
        "generationConfig": generation_config(temperature=0.35, maxOutputTokens=ANSWER_MAX_OUTPUT_TOKENS),
    }
    answer_parts: list[str] = []
    client = get_http_client()
    # Headers normally arrive in ~2 s. `read=` also bounds the wait for headers, so a model in
    # a bad tail (50 s observed on gemini-3.6-flash) is abandoned for the next one instead.
    stream_timeout = httpx.Timeout(60.0, read=STREAM_FIRST_BYTE_S)
    completed = False
    for candidate in gemini_model_cascade(model):
        if completed:
            break
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}"
            f":streamGenerateContent?alt=sse"
        )
        payload = body
        for _attempt in range(2):
            try:
                async with client.stream(
                    "POST",
                    url,
                    json=payload,
                    headers={"x-goog-api-key": api_key},
                    timeout=stream_timeout,
                ) as response:
                    if response.status_code == 400 and (plain := without_thinking(payload)) is not None:
                        logger.info(
                            "Gemini stream rejected thinkingConfig; retrying plain model=%s",
                            candidate,
                        )
                        payload = plain
                        continue
                    if response.status_code != 200:
                        # 404 retired · 429 this model's bucket is empty (the next model has its
                        # own, so no sleep) · 5xx overloaded. All mean: next model, now.
                        logger.warning(
                            "Gemini stream status=%s model=%s; trying next",
                            response.status_code,
                            candidate,
                        )
                        if response.status_code == 429:
                            mark_unavailable(candidate, COOLDOWN_RATE_LIMITED_S, reason="429")
                        elif response.status_code >= 500:
                            mark_unavailable(
                                candidate, COOLDOWN_SERVER_ERROR_S, reason=str(response.status_code)
                            )
                        break

                    async for line in response.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        chunk = line[5:].strip()
                        if not chunk or chunk == "[DONE]":
                            continue
                        try:
                            data = json.loads(chunk)
                        except json.JSONDecodeError:
                            continue
                        for cand in data.get("candidates", []):
                            parts = cand.get("content", {}).get("parts", [])
                            for part in parts:
                                if part.get("thought"):
                                    continue
                                text = part.get("text")
                                if text:
                                    answer_parts.append(text)
                                    yield {"type": "token", "text": text}
                    completed = True
                    break
            except httpx.TimeoutException:
                if answer_parts:
                    # Tokens already reached the client; finish with them rather than restart.
                    logger.warning("Gemini stream stalled mid-answer model=%s; finishing", candidate)
                    completed = True
                    break
                logger.warning(
                    "Gemini stream no first byte within %.0fs model=%s; trying next",
                    STREAM_FIRST_BYTE_S,
                    candidate,
                )
                mark_unavailable(candidate, COOLDOWN_STALLED_S, reason="stalled")
                break
            except httpx.HTTPError:
                logger.warning("Gemini stream transport error model=%s; trying next", candidate, exc_info=True)
                break

    if completed:
        answer = "".join(answer_parts).strip() or build_grounded_fallback(question, hits, locale)
        yield {
            "type": "done",
            "answer": answer,
            "cached": False,
            "sources": _sources_payload(hits),
        }
        try:
            suggestions = await asyncio.wait_for(
                suggest_followups(question, answer, hits, locale),
                timeout=3.5,
            )
        except TimeoutError:
            suggestions = _fallback_suggestions(hits, locale)
        if suggestions:
            yield {"type": "suggestions", "items": suggestions}
        return

    fallback = build_grounded_fallback(question, hits, locale)
    for i in range(0, len(fallback), 24):
        yield {"type": "token", "text": fallback[i : i + 24]}
        await asyncio.sleep(0.012)
    yield {
        "type": "done",
        "answer": fallback,
        "cached": False,
        "sources": _sources_payload(hits),
    }
    suggestions = _fallback_suggestions(hits, locale)
    if suggestions:
        yield {"type": "suggestions", "items": suggestions}
