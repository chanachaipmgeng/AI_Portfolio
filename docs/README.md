# Documentation index

Current system docs for **AI_Portfolio** (Phases 1–8 + polish, including UX Waves 2–3 and Sprint 6 voice/Hands). Sprint backlog in [improvement-plan.md](./improvement-plan.md) is **complete** (0–6); further work is ask-first (Prometheus, Redis threads, etc.).

| Document | Audience | Contents |
|---|---|---|
| [case-study-intake.md](./case-study-intake.md) | You / agents | Checklist + Six-Beat template to import experience from other repos (e.g. eTicket) |
| [architecture.md](./architecture.md) | Architects / reviewers | Topology, pillars, media volume, monorepo, ADRs (incl. ADR-013 i18n) |
| [data-model.md](./data-model.md) | Backend | PostgreSQL ER (incl. gallery/category, profile avatar JSONB), Neo4j, Redis, sync |
| [api.md](./api.md) | Frontend / integrators | HTTP endpoints, work filters/facets, chat `locale`/`history`, SSE, STT rate split |
| [frontend.md](./frontend.md) | Frontend | `/` featured, `/work`, `/profile`, Lucide + motion, EN/TH, chat, Graph, Vision |
| [security.md](./security.md) | Ops / security | Isolation, headers, chat vs STT rate limits, media upload rules |
| [runbook.md](./runbook.md) | Ops | Bring-up, schema patches (no Alembic), volumes, verify, troubleshooting |
| [testing.md](./testing.md) | QA | Smoke matrix (`verify_schema`/`verify_contract`), Playwright, CI |
| [qa-punch-list.md](./qa-punch-list.md) | QA | Latest Compose rebuild findings / open adjustments |
| [test-report/index.html](./test-report/index.html) | QA | Browser screenshot tour (regenerate: `e2e` → `npm run test:report`) |
| [ui-guide/index.html](./ui-guide/index.html) | QA | Full-screen UI guide (routes + control clicks); regenerate: `e2e` → `npm run test:guide`. PDF: [ui-guide/AI-Portfolio-UI-Guide.pdf](./ui-guide/AI-Portfolio-UI-Guide.pdf) via `npm run test:guide:pdf` (or `test:guide:all`) |
| [roadmap.md](./roadmap.md) | Planning | Phase history (1–8) + polish waves |
| [improvement-plan.md](./improvement-plan.md) | Planning | Sprints 0–6 done (orb, Gemini TTS, Silero VAD + barge-in, MediaPipe Hands on `/vision`) |
| [blueprint-alignment.md](./blueprint-alignment.md) | Reviewers | Vision-doc vs shipped stack (keep / skip / polish) |
| [../AGENTS.md](../AGENTS.md) | Agents | Repo map + conventions for Cursor |
| [../contracts/openapi.yaml](../contracts/openapi.yaml) | Contract | OpenAPI 3.1 source of truth |

Start here for local demo: [../README.md](../README.md)
