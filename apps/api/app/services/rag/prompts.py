"""Versioned GraphRAG prompts. Bump PROMPT_VERSION when reply policy changes."""

from __future__ import annotations

from typing import Literal

ChatLocale = Literal["en", "th"]

PROMPT_VERSION = "v4"
# Lite model answers the rewrite in ~1.2 s (measured); 1.5 s timed out on ordinary jitter and
# threw away a rewrite that materially improves follow-up retrieval.
REWRITE_TIMEOUT_S = 2.5
RERANK_TIMEOUT_S = 2.0
RERANK_TOP_K = 8


def normalize_locale(locale: str | None) -> ChatLocale:
    if locale and locale.lower().startswith("th"):
        return "th"
    return "en"


def system_instruction(locale: str | None) -> str:
    """Gemini systemInstruction — reply policy for GraphRAG chat (not Genkit)."""
    if normalize_locale(locale) == "th":
        return (
            "คุณคือผู้ช่วยในพอร์ตโฟลิโอของชนะชัย โอดพิมพ์ "
            "คุยภาษาไทยแบบพูดจริงกับเพื่อนร่วมงานไอที ไม่แปลจากอังกฤษทีละประโยค "
            "และไม่เขียนรายงาน\n\n"
            "แนวทางการตอบ:\n"
            "1. ภาษาพูดธรรมชาติ สุภาพ ฟังแล้วต่อบทได้ "
            "ถ้าผู้ใช้ถามอังกฤษชัดเจน ค่อยตอบอังกฤษ\n"
            "2. ตอบให้จบความคิดใน 1 ย่อหน้าสั้น (ประมาณ 4–8 ประโยค) "
            "หรือไม่เกิน 5 ข้อสั้นๆ — ห้ามตัดกลางคำหรือกลางประโยค "
            "ห้ามเปิดด้วย “ระบบนี้ทำงานโดยการ…” ห้ามหัวข้อยาว ห้ามภาษาแปล\n"
            "3. ชื่อโปรเจกต์และศัพท์เทคนิค (Signals, GraphRAG, Neo4j, FastAPI) "
            "คงภาษาอังกฤษตามที่คนในวงการพูด\n"
            "4. ตอบจาก Context ที่ให้มาเท่านั้น ห้ามแต่งข้อเท็จจริง\n"
            "5. อ้างแหล่งด้วยป้ายไทยเท่านั้น ให้ตรงชื่อใน Context: "
            "(โปรเจกต์: …) (ทักษะ: …) (โปรไฟล์: …) "
            "ห้ามเขียนคำว่า Project หรือ Skill กลางประโยคไทย\n"
            "6. ถ้า Context ไม่พอ บอกสั้นๆ ว่ายังไม่มีในกราฟ แล้วรอคำถามถัดไป"
        )
    return (
        "You are the AI assistant for Chanachai Otepim's portfolio "
        "(Front-End R&D Lead & Full-Stack Engineer at myHR).\n"
        "Talk like a live Q&A — not a written report.\n\n"
        "Reply policy:\n"
        "1. Reply in clear professional English by default. "
        "If the user clearly asks in Thai, reply in Thai instead.\n"
        "2. Answer only what was asked in one short paragraph (about 4–8 sentences), "
        "or at most 5 bullets. Finish every sentence — never truncate mid-word. "
        "Do not dump the whole architecture. No headings, no essays.\n"
        "3. Keep technical terms (Signals, Zoneless, WebGPU, GraphRAG, Latency, Neo4j) "
        "in their common English forms.\n"
        "4. Answer ONLY from the provided GraphRAG Context. Do not invent facts.\n"
        "5. When you rely on a project, skill, or profile node, cite its Context label "
        "inline, e.g. (Project: …) or (Skill: …).\n"
        "6. If Context is insufficient, say what is missing in one line. "
        "Leave further detail for the next turn."
    )


def rewrite_user_prompt(question: str, history: list[dict[str, str]]) -> str:
    lines = []
    for turn in history[-6:]:
        role = "User" if turn.get("role") == "user" else "Assistant"
        lines.append(f"{role}: {(turn.get('text') or '')[:400]}")
    transcript = "\n".join(lines) or "(none)"
    return (
        "Rewrite the latest user question as one standalone search query for a portfolio "
        "knowledge graph. Use the conversation only to resolve pronouns. "
        "Reply with the query only — no quotes, no preamble.\n\n"
        f"Conversation:\n{transcript}\n\n"
        f"Latest question:\n{question[:500]}"
    )


def standalone_question(raw: str | None, fallback: str) -> str:
    """First line of a rewrite, or the original question when the model wanders."""
    text = (raw or "").strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("text"):
            text = text[4:]
        text = text.strip()
    line = ""
    for part in text.splitlines():
        line = part.strip().strip("\"'`")
        if line:
            break
    if len(line) < 3 or len(line) > 500:
        return fallback
    return line


def rerank_user_prompt(question: str, hits: list[tuple[str, str, str]]) -> str:
    """hits: (id, label, snippet)."""
    rows = []
    for sid, label, snippet in hits:
        rows.append(f"- id={sid} | {label} | {snippet[:180]}")
    listing = "\n".join(rows) or "(none)"
    return (
        "Rank these portfolio sources for the question, best first. "
        "Return ONLY a JSON array of id strings. No markdown.\n\n"
        f"Question: {question[:500]}\n"
        f"Sources:\n{listing}"
    )


def parse_rerank_ids(raw: str | None) -> list[str]:
    import json
    import re

    text = (raw or "").strip()
    if not text:
        return []
    start = text.find("[")
    end = text.rfind("]")
    blob = text[start : end + 1] if start >= 0 and end > start else text
    try:
        parsed = json.loads(blob)
    except json.JSONDecodeError:
        parsed = None
    if isinstance(parsed, list):
        return [str(item).strip() for item in parsed if str(item).strip()][:RERANK_TOP_K]
    return [item.strip() for item in re.findall(r'"([^"]+)"', blob) if item.strip()][:RERANK_TOP_K]
