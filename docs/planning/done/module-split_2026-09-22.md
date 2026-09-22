# Module split — god files → services (2026-09-22)

**Status:** Done  
**Scope:** Structure only — no HTTP contract or UI behavior change.

## What shipped

| Area | Before | After |
|---|---|---|
| Ask Voice / Speak | All in `chat-panel.component.ts` (~1.5k lines) | `voice-capture.service.ts` + `speak-controller.service.ts` (panel-scoped); helpers `voice-decision.ts`; history `core/chat-history.ts` |
| Chat SSE | Event loop inside `api/v1/chat.py` | `services/chat/stream.iter_chat_events`; models in `schemas/chat.py` |
| Admin | Single `api/v1/admin.py` | Package `api/v1/admin/` (auth, projects, skills, media, profile); writes via `services/cms/project_write.py` |
| Seed content | Narratives inline in `seed.py` (~1.6k) | `persistence/postgres/seed_catalog/` (profile, skills, 8 projects); `seed.py` keeps ensure/dirty-graph |

## Tests

- `apps/api/tests/test_chat_stream.py` — event order (cache hit, history skip, miss→store)
- `apps/api/tests/test_project_write.py` — unknown skills 422, unpublish clears featured, first publish sets `published_at`
- Karma: `voice-decision.spec.ts`, `chat-history.spec.ts` (+ existing speech/vision)

## Docs / agent guidance updated

`docs/system/{architecture,api,frontend}.md`, `docs/ops/case-study-intake.md`, `AGENTS.md`, `.cursor/rules/{angular-web,fastapi-api}.mdc`, skills `polish-chat-ux` + `enrich-case-study`.

## Explicitly not done (later)

- Split `vision.page` / `graph-workspace.page` when next edited
- Alembic-only schema cutover (dual-run stays)
- Enabling Kafka / pgvector / Genkit as defaults
