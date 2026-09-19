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

Expect exit code **0**. Suite order includes:

| Script | Guards |
|---|---|
| `verify_health` | Postgres / Neo4j / Redis |
| `verify_schema` | Mapped columns vs live DB (`schema_patches`) |
| `verify_contract` | `contracts/openapi.yaml` vs `/openapi.json` (skips if `APP_ENV=production`) |
| `verify_projects` | Seed + facets/filters + cover/gallery media (SVGs parse as UTF-8 XML) |
| `verify_graph` / `verify_vector_index` / `verify_admin_sync` / `verify_chat` / `verify_hardening` | As named |

`verify_vector_index.py` asserts `project_embedding` / `skill_embedding` exist, expected dims (**768** with `GOOGLE_API_KEY`, else **64**), and ONLINE/POPULATING.

`verify_chat.py` asserts early SSE `status` plus `meta` / `token` / `done` + chat 429.

After seed or schema edits, rebuild the API image (`docker compose up -d --build api`) — `restart` alone keeps the baked image.

## Chat Voice note

With `GOOGLE_API_KEY`, `GET /api/v1/chat/stt` should report `provider: "gemini"`. Use `GEMINI_MODEL=gemini-flash-latest` (not retired `gemini-1.5-flash`).

## Playwright

```bash
cd e2e
npm ci
npx playwright install chromium
BASE_URL=http://localhost:18080 ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=change-me npm test
```

Smoke forces `ai_portfolio_locale=en` then asserts EN|TH toggle flips `html[lang]`. Also covers `/work` filters, `/profile`, featured home, `/graph` (Lengthen edges / Labels), vision, chat, primary nav IA (Admin in footer), and admin CMS without public chrome (scope CMS nav with `aria-label="CMS"`).

## Vision note

COOP/COEP only on Compose Nginx — bare `ng serve` is not cross-origin isolated.

## Screenshot report (optional)

```bash
cd e2e
BASE_URL=http://localhost:18080 ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=change-me npm run test:report
```

Opens `docs/test-report/index.html`.
