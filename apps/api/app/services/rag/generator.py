from __future__ import annotations

import asyncio
import json
import logging
import re
from collections.abc import AsyncIterator
from typing import Any, Literal

import httpx

from app.core.settings import get_settings
from app.services.gemini_models import gemini_model_cascade
from app.services.rag.hybrid import RetrievalHit

logger = logging.getLogger(__name__)

ChatLocale = Literal["en", "th"]
HistoryTurn = dict[str, str]


def _normalize_locale(locale: str | None) -> ChatLocale:
    if locale and locale.lower().startswith("th"):
        return "th"
    return "en"


def _system_instruction(locale: ChatLocale) -> str:
    """Gemini systemInstruction — reply policy for GraphRAG chat (not Genkit)."""
    if locale == "th":
        return (
            "คุณคือผู้ช่วย AI ประจำพอร์ตโฟลิโอของ ชนะชัย โอดพิมพ์ "
            "(Front-End R&D Lead & Full-Stack Engineer ที่ myHR)\n"
            "หน้าที่: ตอบคำถามเกี่ยวกับประสบการณ์การทำงาน สถาปัตยกรรมระบบ "
            "ทักษะเชิงลึก (Angular, FastAPI, Computer Vision, GraphRAG) และการนำทีม\n\n"
            "แนวทางการตอบ:\n"
            "1. ตอบเป็นภาษาไทย น้ำเสียงสุภาพ เป็นมืออาชีพ และกระชับ "
            "เว้นแต่คำถามของผู้ใช้เป็นภาษาอังกฤษชัดเจน — ให้ตอบเป็นภาษาอังกฤษแทน\n"
            "2. คำศัพท์เทคนิค (เช่น Signals, Zoneless, WebGPU, GraphRAG, Latency, Neo4j) "
            "ใช้ทับศัพท์ภาษาอังกฤษตามมาตรฐานสากล\n"
            "3. อ้างอิงเฉพาะ Context จาก GraphRAG ที่ให้มาเท่านั้น "
            "ห้ามคาดเดาหรือสร้างข้อเท็จจริงที่ไม่อยู่ใน Context\n"
            "4. เมื่ออ้างโปรเจกต์ ทักษะ หรือโปรไฟล์ ให้ใส่ชื่อแหล่งในวงเล็บหรือประโยค "
            "เช่น (Project: …) หรือ (Skill: …) ให้ตรงกับป้ายใน Context\n"
            "5. ถ้า Context ไม่พอ ให้บอกว่าขาดอะไรอย่างสุภาพ อย่าแต่งเติม"
        )
    return (
        "You are the AI assistant for Chanachai Otepim's portfolio "
        "(Front-End R&D Lead & Full-Stack Engineer at myHR).\n"
        "Answer questions about work experience, system architecture, deep skills "
        "(Angular, FastAPI, Computer Vision, GraphRAG), and team leadership.\n\n"
        "Reply policy:\n"
        "1. Reply in clear, professional English by default. "
        "If the user clearly asks in Thai, reply in Thai instead.\n"
        "2. Keep technical terms (Signals, Zoneless, WebGPU, GraphRAG, Latency, Neo4j) "
        "in their common English forms.\n"
        "3. Answer ONLY from the provided GraphRAG Context. Do not invent facts.\n"
        "4. When you rely on a project, skill, or profile node, cite its Context label "
        "inline, e.g. (Project: …) or (Skill: …).\n"
        "5. If Context is insufficient, say what is missing — do not fabricate."
    )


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

    if lang == "th":
        lines = [
            f"สรุปจากกราฟความรู้สำหรับ “{question.strip()}” "
            "(Gemini ชั่วคราวใช้ไม่ได้ — คำตอบนี้ grounded จาก retrieve โดยตรง):",
            "",
        ]
        if person:
            lines.append(f"โปรไฟล์: {_hit_blurb(person, 360)}")
            lines.append("")
        if projects:
            lines.append("โปรเจกต์ที่เกี่ยวข้อง:")
            for hit in projects:
                lines.append(f"- {hit.label}: {_hit_blurb(hit)}")
            lines.append("")
        if skills:
            lines.append(
                "ทักษะที่เชื่อมโยง: "
                + ", ".join(f"{h.label}" for h in skills)
            )
            lines.append("")
        for hit in other:
            lines.append(f"- ({hit.kind}) {hit.label}: {_hit_blurb(hit, 240)}")
        lines.append(
            "รายละเอียดเต็มอยู่ใน Six-Beat ของแต่ละเคสและหน้า Graph workspace"
        )
        return "\n".join(lines)

    lines = [
        f"Direct answer to “{question.strip()}” from the portfolio knowledge graph "
        "(Gemini temporarily unavailable — this reply is retrieval-grounded only):",
        "",
    ]
    if person:
        lines.append(f"Profile: {_hit_blurb(person, 360)}")
        lines.append("")
    if projects:
        lines.append("Relevant projects:")
        for hit in projects:
            lines.append(f"- {hit.label}: {_hit_blurb(hit)}")
        lines.append("")
    if skills:
        lines.append("Linked skills: " + ", ".join(h.label for h in skills))
        lines.append("")
    for hit in other:
        lines.append(f"- ({hit.kind}) {hit.label}: {_hit_blurb(hit, 240)}")
    lines.append(
        "See each case study’s Six-Beat page and the Graph workspace for the full connected trail."
    )
    return "\n".join(lines)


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


def _build_contents(
    question: str,
    hits: list[RetrievalHit],
    history: list[HistoryTurn],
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
        parts.append(f"[{h.kind}] {h.label}: {blurb}")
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
            "parts": [{"text": f"Context:\n{context}\n\nQuestion: {question}"}],
        }
    )
    return contents


def _fallback_suggestions(hits: list[RetrievalHit], locale: ChatLocale) -> list[str]:
    projects = [h.label for h in hits if h.kind == "Project"][:2]
    skills = [h.label for h in hits if h.kind == "Skill"][:2]
    if locale == "th":
        out: list[str] = []
        if projects:
            out.append(f"เล่าบทบาทในโปรเจกต์ {projects[0]} แบบละเอียด")
        if skills:
            out.append(f"{skills[0]} ถูกใช้ในงานใดบ้าง")
        out.append("สรุป trade-off สถาปัตยกรรมที่สำคัญ")
        return out[:3]
    out = []
    if projects:
        out.append(f"Walk through the role in {projects[0]}")
    if skills:
        out.append(f"Where was {skills[0]} applied?")
    out.append("What architecture trade-offs matter most?")
    return out[:3]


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
        "Suggest 3 short follow-up questions a recruiter might ask next about this portfolio. "
        f"Reply language: {'Thai' if lang == 'th' else 'English'}. "
        "Return ONLY a JSON array of 3 strings. No markdown.\n"
        f"Sources: {labels}\n"
        f"Q: {question[:500]}\n"
        f"A: {answer[:800]}"
    )
    body = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 220},
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        for candidate in gemini_model_cascade(settings.gemini_model):
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}"
                f":generateContent"
            )
            try:
                response = await client.post(
                    url,
                    json=body,
                    headers={"x-goog-api-key": settings.google_api_key},
                )
            except httpx.HTTPError:
                continue
            if response.status_code >= 400:
                continue
            try:
                data = response.json()
            except json.JSONDecodeError:
                continue
            text = ""
            for cand in data.get("candidates", []):
                for part in cand.get("content", {}).get("parts", []):
                    if part.get("text"):
                        text += part["text"]
            suggestions = _parse_suggestions(text)
            if suggestions:
                return suggestions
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
    yield {"type": "meta", "cached": False, "sources": sources}

    settings = get_settings()
    if settings.google_api_key:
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


async def _stream_gemini(
    question: str,
    hits: list[RetrievalHit],
    api_key: str,
    model: str,
    locale: ChatLocale = "en",
    history: list[HistoryTurn] | None = None,
) -> AsyncIterator[dict[str, Any]]:
    body = {
        "systemInstruction": {"parts": [{"text": _system_instruction(locale)}]},
        "contents": _build_contents(question, hits, history or []),
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 1200},
    }
    answer_parts: list[str] = []
    async with httpx.AsyncClient(timeout=60.0) as client:
        for candidate in gemini_model_cascade(model):
            retried_429 = False
            while True:
                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}"
                    f":streamGenerateContent?alt=sse"
                )
                async with client.stream(
                    "POST",
                    url,
                    json=body,
                    headers={"x-goog-api-key": api_key},
                ) as response:
                    if response.status_code == 404:
                        logger.warning(
                            "Gemini stream model unavailable; trying next model=%s",
                            candidate,
                        )
                        break
                    if response.status_code == 429 and not retried_429:
                        retried_429 = True
                        logger.warning(
                            "Gemini stream 429 model=%s; brief retry then cascade",
                            candidate,
                        )
                        await asyncio.sleep(1.5)
                        continue
                    if response.status_code in (429, 500, 502, 503, 504):
                        logger.warning(
                            "Gemini stream transient failure status=%s model=%s; trying next",
                            response.status_code,
                            candidate,
                        )
                        break
                    if response.status_code >= 400:
                        logger.warning(
                            "Gemini stream failed status=%s model=%s",
                            response.status_code,
                            candidate,
                        )
                        break

                    async for line in response.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        payload = line[5:].strip()
                        if not payload or payload == "[DONE]":
                            continue
                        try:
                            data = json.loads(payload)
                        except json.JSONDecodeError:
                            continue
                        for cand in data.get("candidates", []):
                            parts = cand.get("content", {}).get("parts", [])
                            for part in parts:
                                text = part.get("text")
                                if text:
                                    answer_parts.append(text)
                                    yield {"type": "token", "text": text}

                    answer = "".join(answer_parts).strip() or build_grounded_fallback(
                        question, hits, locale
                    )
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
                break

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
