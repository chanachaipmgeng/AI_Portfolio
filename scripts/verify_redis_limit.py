import json
import time
import urllib.error
import urllib.request

# Hit API directly (bypass Nginx) to verify Redis 429
URL = "http://api:8000/api/v1/chat/stream"


def chat(question: str) -> int:
    req = urllib.request.Request(
        URL,
        data=json.dumps({"question": question}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            resp.read()
            return resp.status
    except urllib.error.HTTPError as exc:
        return exc.code


def main() -> None:
    codes = []
    for i in range(1, 8):
        codes.append(chat(f"redis-rate-check-{time.time()}-{i}"))
    print("api-direct codes", codes)
    assert 429 in codes, codes
    print("redis 429 ok")


if __name__ == "__main__":
    main()
