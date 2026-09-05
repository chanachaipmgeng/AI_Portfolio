import json
import urllib.error
import urllib.request

URL = "http://localhost:18080/api/v1/chat/stream"


def chat(question: str) -> tuple[int, str]:
    req = urllib.request.Request(
        URL,
        data=json.dumps({"question": question}).encode("utf-8"),
        headers={"Content-Type": "application/json", "Accept": "text/event-stream"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            return resp.status, body
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        return exc.code, body


def main() -> None:
    q = "How does GraphRAG connect skills to projects in this portfolio?"
    code1, body1 = chat(q)
    print("CALL1", code1)
    print(body1[:800])
    print("token", '"type": "token"' in body1 or '"type":"token"' in body1)
    print("cached1", '"cached": true' in body1 or '"cached":true' in body1)

    code2, body2 = chat(q)
    print(
        "CALL2",
        code2,
        "cached2",
        '"cached": true' in body2 or '"cached":true' in body2,
    )

    codes = []
    for i in range(1, 7):
        code, _ = chat(f"Unique rate probe {i} about FastAPI BackgroundTasks Neo4j sync")
        codes.append(code)
    print("rate codes", codes)


if __name__ == "__main__":
    main()
