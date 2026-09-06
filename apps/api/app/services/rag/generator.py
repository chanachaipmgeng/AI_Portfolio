from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import AsyncIterator
from typing import Any, Literal

import httpx

from app.core.settings import get_settings
from app.services.rag.hybrid import RetrievalHit

logger = logging.getLogger(__name__)

ChatLocale = Literal["en", "th"]


def _normalize_locale(locale: str | None) -> ChatLocale:
    if locale and locale.lower().startswith("th"):
        return "th"
    return "en"


def _system_instruction(locale: ChatLocale) -> str:
    """Gemini systemInstruction — reply policy for GraphRAG chat (not Genkit)."""
    if locale == "th":
        return (
            "คุณคือผู้ช่วย AI ประจำพอร์ตโฟลิโอของ ชนะชัย โอ่เทพิม "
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
            "4. ถ้า Context ไม่พอ ให้บอกว่าขาดอะไรอย่างสุภาพ อย่าแต่งเติม"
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
        "4. If Context is insufficient, say what is missing — do not fabricate."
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
    if lang == "th":
        lines = [
            "จากกราฟความรู้ของพอร์ตโฟลิโอ (dense + sparse + multi-hop):",
            "",
        ]
        for hit in hits:
            lines.append(f"- ({hit.kind}) {hit.label}: {hit.text[:480]}")
        lines.extend(
            [
                "",
                f"สรุปสั้น ๆ ต่อ “{question.strip()}”:",
                "บริบทที่ดึงมาเชื่อมทักษะกับโปรเจกต์ผ่าน GraphRAG และสถาปัตยกรรมที่เกี่ยวข้อง "
                "โดยไม่อ้างข้อเท็จจริงนอก Context ที่ได้รับ",
            ]
        )
        return "\n".join(lines)

    lines = [
        "Based on the portfolio knowledge graph (dense + sparse + multi-hop retrieval):",
        "",
    ]
    for hit in hits:
        lines.append(f"- ({hit.kind}) {hit.label}: {hit.text[:480]}")
    lines.extend(
        [
            "",
            f"Direct answer to “{question.strip()}”:",
            "These connected skills and projects show how the portfolio demonstrates GraphRAG, "
            "polyglot persistence, and lead-level architecture decisions without inventing facts "
            "outside the retrieved graph context.",
        ]
    )
    return "\n".join(lines)


_CHAT_MODEL_FALLBACKS = (
    "gemini-flash-latest",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
)


def _chat_models(primary: str) -> list[str]:
    ordered: list[str] = []
    for name in (primary.strip(), *_CHAT_MODEL_FALLBACKS):
        if name and name not in ordered:
            ordered.append(name)
    return ordered


async def stream_answer(
    question: str,
    hits: list[RetrievalHit],
    locale: str | None = None,
) -> AsyncIterator[dict[str, Any]]:
    lang = _normalize_locale(locale)
    sources = _sources_payload(hits)
    yield {"type": "meta", "cached": False, "sources": sources}

    settings = get_settings()
    if settings.google_api_key:
        async for event in _stream_gemini(
            question,
            hits,
            settings.google_api_key,
            settings.gemini_model,
            lang,
        ):
            yield event
        return

    answer = build_grounded_fallback(question, hits, lang)
    # Simulate token streaming for UX without an API key
    chunk_size = 24
    for i in range(0, len(answer), chunk_size):
        yield {"type": "token", "text": answer[i : i + chunk_size]}
        await asyncio.sleep(0.012)
    yield {"type": "done", "answer": answer, "cached": False, "sources": sources}


async def _stream_gemini(
    question: str,
    hits: list[RetrievalHit],
    api_key: str,
    model: str,
    locale: ChatLocale = "en",
) -> AsyncIterator[dict[str, Any]]:
    context = "\n\n".join(f"[{h.kind}] {h.label}: {h.text}" for h in hits) or "No graph context."
    user_prompt = f"Context:\n{context}\n\nQuestion: {question}"
    body = {
        "systemInstruction": {"parts": [{"text": _system_instruction(locale)}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 1200},
    }
    answer_parts: list[str] = []
    async with httpx.AsyncClient(timeout=60.0) as client:
        for candidate in _chat_models(model):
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
                    continue
                if response.status_code >= 400:
                    logger.warning("Gemini stream failed status=%s", response.status_code)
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
