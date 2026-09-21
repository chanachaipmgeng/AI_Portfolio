#!/usr/bin/env python3
"""Probe prompt v3 — Thai wording, cites, speakable strip."""

from __future__ import annotations

import json
import re
import sys
import time
import urllib.request

BASE = "http://localhost:18080"
CITE_RE = re.compile(
    r"\((?:Project|Skill|Person|Technology|โปรเจกต์|ทักษะ|โปรไฟล์|เทคโนโลยี)\s*[:：][^)]*\)",
    re.I,
)
FOOT_RE = re.compile(r"\s*\[\d+\]")


def speakable(text: str) -> str:
    cleaned = CITE_RE.sub("", text)
    cleaned = FOOT_RE.sub("", cleaned)
    return " ".join(cleaned.split())


def chat(question: str, locale: str) -> dict:
    started = time.perf_counter()
    req = urllib.request.Request(
        f"{BASE}/api/v1/chat/stream",
        data=json.dumps({"question": question, "locale": locale}).encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json", "Accept": "text/event-stream"},
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        body = resp.read().decode("utf-8")
    events = []
    for line in body.splitlines():
        if line.startswith("data:"):
            try:
                events.append(json.loads(line[5:].strip()))
            except json.JSONDecodeError:
                pass
    meta = next((e for e in events if e.get("type") == "meta"), {})
    done = next((e for e in events if e.get("type") == "done"), {})
    suggestions = next((e.get("items") for e in events if e.get("type") == "suggestions"), [])
    answer = (done.get("answer") or "").strip()
    return {
        "locale": locale,
        "ms": int((time.perf_counter() - started) * 1000),
        "promptVersion": meta.get("promptVersion"),
        "cached": meta.get("cached"),
        "len": len(answer),
        "thai": sum(1 for ch in answer if "\u0e00" <= ch <= "\u0e7f"),
        "answer": answer,
        "has_en_cite": bool(re.search(r"\((?:Project|Skill|Person|Technology)\s*[:：]", answer)),
        "has_th_cite": bool(re.search(r"\((?:โปรเจกต์|ทักษะ|โปรไฟล์|เทคโนโลยี)\s*[:：]", answer)),
        "speakable": speakable(answer),
        "suggestions": suggestions,
        "generateMs": done.get("generateMs"),
    }


if __name__ == "__main__":
    results = [
        chat("How does GraphRAG connect skills to projects?", "en"),
        chat("GraphRAG ดึงบริบทจากกราฟอย่างไร?", "th"),
        chat("เล่าสั้นๆ ว่าทำไมถึงใช้ Neo4j ไม่ใช้ pgvector", "th"),
    ]
    out = json.dumps(results, ensure_ascii=False, indent=2)
    sys.stdout.buffer.write(out.encode("utf-8"))
    Path = __import__("pathlib").Path
    Path("scratch/probe_chat_v3.out.json").write_text(out, encoding="utf-8")
