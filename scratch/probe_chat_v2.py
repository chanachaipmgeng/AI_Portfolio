#!/usr/bin/env python3
"""Probe conversational prompt v2 — EN + TH length and version."""

from __future__ import annotations

import json
import time
import urllib.request

BASE = "http://localhost:18080"


def chat(question: str, locale: str) -> None:
    started = time.perf_counter()
    req = urllib.request.Request(
        f"{BASE}/api/v1/chat/stream",
        data=json.dumps({"question": question, "locale": locale}).encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json", "Accept": "text/event-stream"},
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        body = resp.read().decode("utf-8", errors="replace")
    elapsed = int((time.perf_counter() - started) * 1000)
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
    thai = sum(1 for ch in answer if "\u0e00" <= ch <= "\u0e7f")
    print(f"\n=== {locale} ===")
    print(f"ms={elapsed} promptVersion={meta.get('promptVersion')} cached={meta.get('cached')}")
    print(f"len={len(answer)} thai={thai} generateMs={done.get('generateMs')}")
    print(f"preview={answer[:360]!r}")
    print(f"suggestions={suggestions}")


if __name__ == "__main__":
    chat("How does GraphRAG connect skills to projects?", "en")
    chat("GraphRAG ดึงบริบทจากกราฟอย่างไร?", "th")
