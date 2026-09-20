#!/usr/bin/env python3
"""Golden-set eval for GraphRAG chat. Not part of verify_all (uses the chat rate bucket).

Checks, per question in docs/artifacts/eval/questions.json:
- retrieval hit: `done.sources` is non-empty
- citation: a source label appears in the answer, or a Context-style `(Kind: …)` cite
- Thai script in the answer when `expectThai` is true
"""

from __future__ import annotations

import json
import re
import sys
import time
from pathlib import Path

from verify_lib import BASE, fetch

ROOT = Path(__file__).resolve().parents[1]
QUESTIONS = ROOT / "docs" / "artifacts" / "eval" / "questions.json"
CITE = re.compile(
    r"\((?:Project|Skill|Person|Technology|โปรเจกต์|ทักษะ)\s*:",
    re.IGNORECASE,
)
THAI = re.compile(r"[\u0e00-\u0e7f]")


def chat(question: str, locale: str) -> tuple[int, str]:
    payload = json.dumps({"question": question, "locale": locale}).encode("utf-8")
    status, _, raw = fetch(
        "/api/v1/chat/stream",
        method="POST",
        body=payload,
        headers={"Content-Type": "application/json", "Accept": "text/event-stream"},
        timeout=90,
    )
    return status, raw.decode("utf-8", errors="replace")


def events(body: str) -> list[dict]:
    found: list[dict] = []
    for line in body.splitlines():
        if not line.startswith("data:"):
            continue
        try:
            payload = json.loads(line[5:].strip())
        except json.JSONDecodeError:
            continue
        if isinstance(payload, dict):
            found.append(payload)
    return found


def score(item: dict, body: str) -> dict:
    ev = events(body)
    done = next((row for row in ev if row.get("type") == "done"), {})
    answer = str(done.get("answer") or "")
    sources = done.get("sources") if isinstance(done.get("sources"), list) else []
    labels = [str(src.get("label") or "") for src in sources if isinstance(src, dict)]
    cited = any(label and label in answer for label in labels) or bool(CITE.search(answer))
    row = {
        "id": item["id"],
        "retrieval": bool(sources),
        "citation": cited,
        "sources": len(sources),
    }
    if item.get("expectThai"):
        row["thai"] = bool(THAI.search(answer))
    return row


def main() -> int:
    questions = json.loads(QUESTIONS.read_text(encoding="utf-8"))
    print(f"Eval chat at {BASE} n={len(questions)}")
    rows: list[dict] = []
    for item in questions:
        status, body = chat(item["question"], item.get("locale") or "en")
        if status == 429:
            print("  rate limited; waiting 65s")
            time.sleep(65)
            status, body = chat(item["question"], item.get("locale") or "en")
        assert status == 200, f"{item['id']} {status} {body[:240]}"
        row = score(item, body)
        rows.append(row)
        print(f"  {row['id']}: retrieval={row['retrieval']} citation={row['citation']} sources={row['sources']}"
              + (f" thai={row['thai']}" if "thai" in row else ""))

    n = len(rows)
    retrieval = sum(1 for row in rows if row["retrieval"])
    citation = sum(1 for row in rows if row["citation"])
    thai_rows = [row for row in rows if "thai" in row]
    thai = sum(1 for row in thai_rows if row["thai"])
    print(
        f"baseline retrieval={retrieval}/{n} citation={citation}/{n}"
        + (f" thai={thai}/{len(thai_rows)}" if thai_rows else "")
    )
    failed = retrieval < n or citation < n or thai < len(thai_rows)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
