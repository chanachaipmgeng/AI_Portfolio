from __future__ import annotations

import json
from collections.abc import AsyncIterator
from typing import Any, Literal

import httpx

from app.core.settings import get_settings
from app.services.rag.hybrid import RetrievalHit

ChatLocale = Literal["en", "th"]


def _normalize_locale(locale: str | None) -> ChatLocale:
    if locale and locale.lower().startswith("th"):
        return "th"
    return "en"


def _language_instruction(locale: ChatLocale) -> str:
    if locale == "th":
        return (
            "Reply in Thai (ภาษาไทย). Keep technical terms (GraphRAG, Neo4j, Angular) "
            "in their common English form when clearer."
        )
    return "Reply in English."


def _sources_payload(hits: list[RetrievalHit]) -> list[dict[str, Any]]:
    return [
        {
            "id": hit.id,
            "label": hit.label,
            "kind": hit.kind,
            "score": round(hit.score, 4),
            "channel": hit.channel,
            "snippet": _preview_snippet(hit.text),
        }
        for hit in hits
    ]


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
            lines.append(f"- ({hit.kind}) {hit.label}: {hit.text[:280]}")
        lines.extend(
            [
                "",
                f"คำตอบโดยตรงต่อ “{question.strip()}”:",
                "ทักษะและโปรเจกต์ที่เชื่อมกันนี้แสดง GraphRAG, polyglot persistence "
                "และการตัดสินใจสถาปัตยกรรมระดับ lead โดยไม่อ้างข้อเท็จจริงนอกบริบทที่ดึงมา",
            ]
        )
        return "\n".join(lines)

    lines = [
        "Based on the portfolio knowledge graph (dense + sparse + multi-hop retrieval):",
        "",
    ]
    for hit in hits:
        lines.append(f"- ({hit.kind}) {hit.label}: {hit.text[:280]}")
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
    yield {"type": "done", "answer": answer, "cached": False, "sources": sources}


async def _stream_gemini(
    question: str,
    hits: list[RetrievalHit],
    api_key: str,
    model: str,
    locale: ChatLocale = "en",
) -> AsyncIterator[dict[str, Any]]:
    context = "\n\n".join(f"[{h.kind}] {h.label}: {h.text}" for h in hits) or "No graph context."
    prompt = (
        "You are the portfolio owner's GraphRAG assistant. Answer ONLY from the context. "
        "If context is insufficient, say what is missing. Be concise and technical. "
        f"{_language_instruction(locale)}\n\n"
        f"Context:\n{context}\n\nQuestion: {question}"
    )
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}"
        f":streamGenerateContent?alt=sse&key={api_key}"
    )
    body = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 768},
    }
    answer_parts: list[str] = []
    async with httpx.AsyncClient(timeout=60.0) as client:
        async with client.stream("POST", url, json=body) as response:
            if response.status_code >= 400:
                # Fall back to grounded local answer
                fallback = build_grounded_fallback(question, hits, locale)
                for i in range(0, len(fallback), 24):
                    yield {"type": "token", "text": fallback[i : i + 24]}
                yield {
                    "type": "done",
                    "answer": fallback,
                    "cached": False,
                    "sources": _sources_payload(hits),
                }
                return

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

    answer = "".join(answer_parts).strip() or build_grounded_fallback(question, hits, locale)
    yield {"type": "done", "answer": answer, "cached": False, "sources": _sources_payload(hits)}
