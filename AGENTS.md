# AGENTS.md — AI_Portfolio

Guidance for coding agents working in this monorepo.

## Repo map

| Path | Role |
|---|---|
| `apps/web` | Angular 19 zoneless SPA (Signals, Tailwind) |
| `apps/api` | FastAPI GraphRAG + admin CMS |
| `contracts/openapi.yaml` | HTTP contract (source of truth) |
| `docs/` | Architecture, API, frontend, runbook, testing |
| `infra/` | Docker / Nginx |
| `e2e/` | Playwright |
| `scripts/` | `verify_*.py`, model fetch |
| `.cursor/rules/` | Persistent project rules |
| `.cursor/skills/` | Project agent skills (`enrich-case-study`, i18n, verify, OpenAPI sync, `polish-chat-ux`) |

## Hard constraints

- PostgreSQL is source of truth; Neo4j/Redis are derived/ephemeral — **no** browser → Bolt.
- Sync stays FastAPI `BackgroundTasks` + Admin Retry (ADR-003) — do not add Kafka/Debezium.
- Dense retrieve: Neo4j vector indexes (ADR-008) — do not migrate to pgvector unless explicitly requested.
- Feedback loop is Redis soft-reweight (ADR-012), **not** model training.
- Public UI is EN/TH (ADR-013); Admin chrome follows locale; CMS body SoT English unless a bilingual schema is requested.
- Chat Voice = Gemini STT (preferred) or Whisper → text → GraphRAG Ask; do not ship audio→answer that skips retrieval.
- Chat SSE: `status` / `meta` / `token` / `done` / `suggestions` / `error`; optional multi-turn `history` (skips semantic cache).
- Prefer editing OpenAPI + `docs/api.md` / `docs/frontend.md` when changing public contracts or chrome.
- Importing experience from another local repo: follow [docs/case-study-intake.md](docs/case-study-intake.md) and skill `enrich-case-study`.
- Default chat model: `GEMINI_MODEL=gemini-flash-latest` (retired `gemini-1.5-flash` returns 404 on current AI Studio keys).

## Local demo

- Compose site: `http://localhost:18080` (`NGINX_PORT`)
- Verify: `python scripts/verify_all.py`
- E2E: `cd e2e && npm test` (force `ai_portfolio_locale=en` in smoke `beforeEach`; install Chromium if needed: `npx playwright install chromium`)

## Docs index

Start at [docs/README.md](docs/README.md). Interview trade-offs: [docs/blueprint-alignment.md](docs/blueprint-alignment.md).
