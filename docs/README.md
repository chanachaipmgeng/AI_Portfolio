# Documentation index

Current system docs for **AI_Portfolio** (Phases 1–8 + polish: micro / deferred / EN–TH i18n).

| Document | Audience | Contents |
|---|---|---|
| [case-study-intake.md](./case-study-intake.md) | You / agents | Checklist + Six-Beat template to import experience from other repos (e.g. eTicket) |
| [architecture.md](./architecture.md) | Architects / reviewers | Topology, pillars, media volume, monorepo, ADRs (incl. ADR-013 i18n) |
| [data-model.md](./data-model.md) | Backend | PostgreSQL ER (incl. media/profile/`preview_video_url`), Neo4j, Redis, sync |
| [api.md](./api.md) | Frontend / integrators | HTTP endpoints, profile, media, feedback, chat `locale`, SSE `status`, Gemini/Whisper STT |
| [frontend.md](./frontend.md) | Frontend | Public routes, EN/TH toggle, Admin CMS hub, Six-Beat, Graph, Chat, Vision |
| [security.md](./security.md) | Ops / security | Isolation, headers, rate limits, media upload rules |
| [runbook.md](./runbook.md) | Ops | Bring-up, volumes (`media_data`), verify, troubleshooting |
| [testing.md](./testing.md) | QA | Smoke matrix, Playwright (lang toggle, admin-media), CI |
| [qa-punch-list.md](./qa-punch-list.md) | QA | Latest Compose rebuild findings / open adjustments |
| [test-report/index.html](./test-report/index.html) | QA | Browser screenshot tour (regenerate: `e2e` → `npm run test:report`) |
| [roadmap.md](./roadmap.md) | Planning | Phase history (1–8) + polish waves |
| [blueprint-alignment.md](./blueprint-alignment.md) | Reviewers | Vision-doc vs shipped stack (keep / skip / polish) |
| [../AGENTS.md](../AGENTS.md) | Agents | Repo map + conventions for Cursor |
| [../contracts/openapi.yaml](../contracts/openapi.yaml) | Contract | OpenAPI 3.1 source of truth |

Start here for local demo: [../README.md](../README.md)
