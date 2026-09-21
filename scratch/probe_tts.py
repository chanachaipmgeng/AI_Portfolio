#!/usr/bin/env python3
import json
import time
import urllib.error
import urllib.request

BASE = "http://localhost:18080"


def tts(text: str, locale: str) -> None:
    started = time.perf_counter()
    req = urllib.request.Request(
        f"{BASE}/api/v1/chat/tts",
        data=json.dumps({"text": text, "locale": locale}).encode("utf-8"),
        method="POST",
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=40) as resp:
            raw = resp.read()
            code = resp.status
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        code = exc.code
    elapsed = int((time.perf_counter() - started) * 1000)
    print(f"TTS {locale} http={code} ms={elapsed} bytes={len(raw)} riff={raw.startswith(b'RIFF')} preview={raw[:80]!r}")


if __name__ == "__main__":
    tts("GraphRAG grounds every answer.", "en")
    tts("ระบบตอบจากกราฟความรู้", "th")
