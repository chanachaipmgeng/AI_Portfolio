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

With `GOOGLE_API_KEY`, `GET /api/v1/chat/stt` should report `provider: "gemini"`. Use `GEMINI_MODEL=gemini-3.6-flash` and `GEMINI_STT_MODEL=gemini-3.5-transcribe`. If `docker compose logs api` shows `Gemini stream 429 … brief retry then cascade` on every Ask, the configured id has no quota on this key — pick a Flash id.

## Playwright

PowerShell:

```powershell
$env:BASE_URL='http://localhost:18080'
$env:ADMIN_EMAIL='admin@example.com'
$env:ADMIN_PASSWORD='change-me'
npm test
```

Smoke `beforeEach` forces `ai_portfolio_locale=en` then asserts EN|TH toggle flips `html[lang]`. Current cases also cover `/work` filters, `/profile` (scroll the radar heading into view before asserting the deferred chart), featured home, `/graph` (Lengthen edges, Labels, Jump to project, Ask FAB opens dock), vision controls (**Hands** pill), Ask dock composer (FAB is a button; Escape returns focus), case-study TOC, ≤390px tab bar, Ctrl+K palette, profile sub-nav, theme cycle (`html[data-theme]`), primary nav IA (**Work · Profile · Graph**; Admin in footer; Chat not in header), and admin CMS without public chrome (scope CMS nav with `aria-label="CMS"`). `chat-flow` asserts Export after an assistant answer and a Thai Ask. Admin profile name uses `.first()` because language rows share `formcontrolname="name"`.

## Vision note

COOP/COEP only on Compose Nginx — bare `ng serve` is not cross-origin isolated. `verify_hardening.py` asserts `/ort/*.mjs` is `Content-Type: application/javascript`, plus hand landmarker `.task` and MediaPipe wasm when the web image ships them. After editing a bind-mounted nginx config, `docker compose exec nginx nginx -s reload`. Overlay modes: detect / pose / both / face / hands.

Web unit tests (Karma, not Vitest):

```powershell
cd apps/web
npx ng test --watch=false --browsers=ChromeHeadless
```

## Dark · Modern tour (optional)

Captures every public + admin screen with `data-theme=dark` and `data-style=modern` only:

```powershell
cd e2e
$env:BASE_URL='http://localhost:18080'
$env:ADMIN_EMAIL='admin@example.com'
$env:ADMIN_PASSWORD='change-me'
npm run test:dark-modern
```

Opens `docs/artifacts/dark-modern/index.html`.

## Screenshot report (optional)

```bash
cd e2e
BASE_URL=http://localhost:18080 ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=change-me npm run test:report
```

Opens `docs/artifacts/test-report/index.html`.

## UI guide + PDF (optional)

Clicks primary chrome controls and full-page captures → `docs/artifacts/ui-guide/` + printable PDF:

```powershell
cd e2e
$env:BASE_URL='http://localhost:18080'
$env:ADMIN_EMAIL='admin@example.com'
$env:ADMIN_PASSWORD='change-me'
npm run test:guide:all
```

Outputs `docs/artifacts/ui-guide/index.html`, `screenshots/*.png`, and `AI-Portfolio-UI-Guide.pdf`. Capture tour should include Appearance panel open, style simple/luxe, and accent hex when those surfaces change.