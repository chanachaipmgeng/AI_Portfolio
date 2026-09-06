---
name: verify-stack
description: Bring up Compose, run verify_all and Playwright smoke for AI_Portfolio. Use when verifying the stack, running smoke tests, checking health after changes, or preparing a demo on localhost:18080.
---

# Verify AI_Portfolio stack

## Bring-up

```bash
cp -n .env.example .env   # or copy on Windows if missing
docker compose up --build -d
```

Site: `http://localhost:18080`

## API smoke

```bash
python scripts/verify_all.py
```

Expect exit code **0**. Individual scripts live under `scripts/verify_*.py`.
`verify_chat.py` asserts early SSE `status` plus `meta` / `token` / `done`.

## Chat Voice note

With `GOOGLE_API_KEY`, `GET /api/v1/chat/stt` should report `provider: "gemini"`. Use `GEMINI_MODEL=gemini-flash-latest` (not retired `gemini-1.5-flash`).

## Playwright

```bash
cd e2e
npm ci
npx playwright install chromium
BASE_URL=http://localhost:18080 ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=change-me npm test
```

Smoke forces `ai_portfolio_locale=en` then asserts EN|TH toggle flips `html[lang]`.

## Vision note

COOP/COEP only on Compose Nginx — bare `ng serve` is not cross-origin isolated.

## Screenshot report (optional)

```bash
cd e2e
BASE_URL=http://localhost:18080 ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=change-me npm run test:report
```

Opens `docs/test-report/index.html`.
