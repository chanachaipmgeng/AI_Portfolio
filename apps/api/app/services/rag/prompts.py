"""Versioned GraphRAG prompts. Bump PROMPT_VERSION when reply policy changes."""

from __future__ import annotations

from typing import Literal

ChatLocale = Literal["en", "th"]

PROMPT_VERSION = "v1"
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
