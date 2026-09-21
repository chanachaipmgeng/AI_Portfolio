#!/usr/bin/env python3
"""Targeted live probe: STT status, EN/TH Ask, TTS, optional TTS→STT."""

from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

BASE = "http://localhost:18080"


def fetch(path: str, method: str = "GET", body: bytes | None = None, headers: dict | None = None, timeout: int = 90):
    req = urllib.request.Request(
        f"{BASE}{path}",
        data=body,
        method=method,
        headers=headers or {},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, dict(resp.headers), resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, dict(exc.headers or {}), exc.read()


def events(raw: str) -> list[dict]:
    found: list[dict] = []
    for line in raw.splitlines():
        if not line.startswith("data:"):
            continue
        try:
            payload = json.loads(line[5:].strip())
        except json.JSONDecodeError:
            continue
        if isinstance(payload, dict):
            found.append(payload)
    return found


def chat(question: str, locale: str) -> None:
    started = time.perf_counter()
    code, headers, raw = fetch(
        "/api/v1/chat/stream",
        method="POST",
        body=json.dumps({"question": question, "locale": locale}).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "text/event-stream"},
        timeout=90,
    )
    elapsed = int((time.perf_counter() - started) * 1000)
    body = raw.decode("utf-8", errors="replace")
    evs = events(body)
    types = [e.get("type") for e in evs]
    statuses = [e.get("stage") for e in evs if e.get("type") == "status"]
    meta = next((e for e in evs if e.get("type") == "meta"), {})
    done = next((e for e in evs if e.get("type") == "done"), {})
    err = next((e for e in evs if e.get("type") == "error"), None)
    tokens = "".join(e.get("text", "") for e in evs if e.get("type") == "token")
    answer = (done.get("answer") or tokens).strip()
    suggestions = next((e.get("items") for e in evs if e.get("type") == "suggestions"), [])
    print(f"\n=== CHAT {locale} ===")
    print(f"http={code} elapsed_ms={elapsed} remaining={headers.get('X-RateLimit-Remaining')}")
    print(f"status_stages={statuses}")
    print(f"event_types={types}")
    print(f"cached={meta.get('cached')} promptVersion={meta.get('promptVersion')}")
    print(f"sources={len(meta.get('sources') or done.get('sources') or [])}")
    print(
        "timings",
        {
            "embedMs": done.get("embedMs"),
            "retrieveMs": done.get("retrieveMs"),
            "generateMs": done.get("generateMs"),
        },
    )
    if err:
        print(f"ERROR {err}")
    preview = answer.replace("\n", " ")[:280]
    print(f"answer_len={len(answer)} preview={preview!r}")
    print(f"suggestions={suggestions}")
    thai_chars = sum(1 for ch in answer if "\u0e00" <= ch <= "\u0e7f")
    print(f"thai_chars={thai_chars}")


def tts(text: str, locale: str, save_as: Path | None = None) -> bytes | None:
    started = time.perf_counter()
    code, headers, raw = fetch(
        "/api/v1/chat/tts",
        method="POST",
        body=json.dumps({"text": text, "locale": locale}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        timeout=40,
    )
    elapsed = int((time.perf_counter() - started) * 1000)
    print(f"\n=== TTS {locale} ===")
    print(f"http={code} elapsed_ms={elapsed} bytes={len(raw)} remaining={headers.get('X-RateLimit-Remaining')}")
    if code == 200 and raw.startswith(b"RIFF"):
        print(f"wav_ok sample={raw[22:24]!r} data_len={len(raw) - 44}")
        if save_as:
            save_as.write_bytes(raw)
            print(f"saved {save_as}")
        return raw
    print(f"body_preview={raw[:180]!r}")
    return None


def transcribe(wav: bytes, locale: str, filename: str = "probe.wav") -> None:
    boundary = "----probeBoundary"
    parts = [
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"locale\"\r\n\r\n{locale}\r\n".encode(),
        (
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
            f"Content-Type: audio/wav\r\n\r\n"
        ).encode()
        + wav
        + b"\r\n",
        f"--{boundary}--\r\n".encode(),
    ]
    body = b"".join(parts)
    started = time.perf_counter()
    code, headers, raw = fetch(
        "/api/v1/chat/transcribe",
        method="POST",
        body=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        timeout=40,
    )
    elapsed = int((time.perf_counter() - started) * 1000)
    print(f"\n=== STT {locale} ===")
    print(f"http={code} elapsed_ms={elapsed} remaining={headers.get('X-RateLimit-Remaining')}")
    try:
        print(raw.decode("utf-8", errors="replace")[:400])
    except Exception:
        print(raw[:200])


def main() -> int:
    code, _, raw = fetch("/api/v1/chat/stt")
    print("=== STT STATUS ===")
    print(code, raw.decode("utf-8", errors="replace"))

    chat("Which projects use Neo4j in this portfolio?", "en")
    chat("สรุปว่าพอร์ตนี้ใช้ GraphRAG อย่างไร", "th")

    en_wav = tts("GraphRAG grounds every answer in the portfolio graph.", "en", Path("scratch/probe_en.wav"))
    th_wav = tts("ระบบนี้ตอบจากกราฟความรู้ของพอร์ตโฟลิโอ", "th", Path("scratch/probe_th.wav"))
    if en_wav:
        transcribe(en_wav, "en", "probe_en.wav")
    if th_wav:
        transcribe(th_wav, "th", "probe_th.wav")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
