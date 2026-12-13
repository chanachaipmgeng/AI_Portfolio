# AGENTS.md — AI_Portfolio

Guidance for coding agents working in this monorepo.

## Repo map

| Path | Role |
|---|---|
| `apps/web` | Angular 19 zoneless SPA (Signals, Tailwind, Lucide, JARVIS blue light/dark theme) |
| `apps/api` | FastAPI GraphRAG + admin CMS |
| `contracts/openapi.yaml` | HTTP contract (source of truth) |
| `docs/` | `system/` SoT · `ops/` · `planning/done|open` (dated) · `artifacts/` — see [docs/README.md](docs/README.md) |
| `infra/` | Docker / Nginx |
| `e2e/` | Playwright |
| `scripts/` | `verify_*.py` (incl. schema + contract drift), model fetch |
| `.cursor/rules/` | Persistent project rules (incl. `docs-layout`) |
| `.cursor/skills/` | `enrich-case-study`, `add-i18n-string`, `verify-stack`, `sync-docs-openapi`, `polish-chat-ux`, `graph-workspace`, `edge-vision`, `maintain-docs` |

## Hard constraints

- PostgreSQL is source of truth; Neo4j/Redis are derived/ephemeral — **no** browser → Bolt.
- Sync default: FastAPI `BackgroundTasks` + Admin Retry (ADR-003). Optional `KAFKA_ENABLED` publish is stub-only — no Debezium unless explicitly requested.
- Dense retrieve default: Neo4j vector indexes + densified Project `contextText` (`Grounding: v2`); guard with `scripts/verify_vector_index.py` (dims + ONLINE). `DENSE_BACKEND=pgvector` is dual-run stub with Neo4j fallback — do not cut over production ANN without explicit request (ADR-008).
- Feedback loop is Redis soft-reweight (ADR-012), **not** model training.
- Public UI is EN/TH (ADR-013); Admin chrome follows locale; CMS body SoT English unless a bilingual schema is requested.
- Chat Voice = Gemini STT (preferred) or Whisper → text → GraphRAG Ask; speak the answer with `POST /chat/tts` (Gemini and/or ElevenLabs via `TTS_PROVIDER`) or `speechSynthesis`. A Speak turn sticks to the first successful `X-TTS-Provider` (`TtsRequest.provider`) and pins one OS browser voice per locale. Do not ship audio→answer that skips retrieval.
- Chat SSE: `status` / `meta` / `token` / `done` / `suggestions` / `error`; optional multi-turn `history` (skips semantic cache). Event loop is `services/chat/stream.iter_chat_events`; schemas in `schemas/chat.py`. Invalidate Redis semantic cache on project sync + Admin profile save.
- Admin HTTP is `api/v1/admin/` package (not a single `admin.py`); project writes go through `services/cms/project_write.py`. Seed narratives live in `persistence/postgres/seed_catalog/`; `seed.py` holds ensure/dirty-graph logic only.
- Schema: **dual-run** Alembic (`apps/api/alembic/`) + `schema_patches.PATCH_STATEMENTS` at startup; pair `models.py` changes with patches until Alembic cutover; guard with `scripts/verify_schema.py`.
- Optional flags (default off / safe): `TTS_PROVIDER` + ElevenLabs, `GENERATOR_BACKEND=genkit` (Python stub → raw `stream_answer`), Kafka profile, pgvector dense backend.
- Prefer editing OpenAPI + `docs/system/api.md` / `docs/system/frontend.md` when changing public contracts or chrome; guard with `scripts/verify_contract.py`. Structural public catalogs (brand, contact, home competencies, diagrams, matrix buckets, palette pages) live in `apps/web/src/app/data/site-content.ts` + `SiteContentService` — not scattered in page components.
- Importing experience from another local repo: follow [docs/ops/case-study-intake.md](docs/ops/case-study-intake.md) and skill `enrich-case-study` (include `category` / `client` / `period` / `gallery`). This monorepo’s own case study slug is `graph-rag-portfolio-platform`.
- Default chat model: `GEMINI_MODEL=gemini-3.6-flash`; side calls `GEMINI_LIGHT_MODEL=gemini-3.5-flash-lite`; STT `GEMINI_STT_MODEL=gemini-3.5-transcribe`; TTS `gemini-3.1-flash-tts-preview`. All Gemini calls send `thinkingLevel: minimal` via `gemini_models.generation_config()` (saves ~2.3 s TTFB); the answer stream skips a model with no first byte in 10 s and cascades on 429 without sleeping. Free AI Studio keys have no Pro quota (`gemini-3.1-pro-preview` / `gemini-pro-latest` → 429) and `gemini-1.5-*` / `gemini-2.5-*` text models 404 — keep them out of `gemini_models.GEMINI_MODEL_FALLBACKS` / `GEMINI_LIGHT_FALLBACKS` / `GEMINI_STT_FALLBACKS`. Embeddings: `gemini-embedding-001` (768-d) when `GOOGLE_API_KEY` is set.
- Optional **ai-core-service cutover**: set `AI_CORE_API_KEY` plus `AI_CORE_URL` **or** `AI_CORE_MGMT_URL` (mgmt BFF → `{mgmt}/v1/core/gateway`; explicit URL wins) to route embeddings, STT, TTS, `gemini_complete`, and answer streaming through the shared gateway (GraphRAG prompts/retrieve stay local). Empty key or unresolved URL → legacy direct provider calls. Client: `app/services/ai_core/`. A call the core cannot serve (down, 5xx, unconfigured, local-hash embeds) falls back per call to this API's own keys unless `AI_CORE_DIRECT_FALLBACK=false`. Shared network: `docker-compose.ai-core.yml` + untracked `.env.ai-core` from `ai-core-service/scripts/bootstrap-projects.ps1`. Public `GET /ecosystem/ai-core` (30 s cache, no URLs/keys) feeds the Live ai-core panel on `ai-core-service-platform`; ecosystem case studies live in `seed_catalog/projects_ecosystem.py`.
- Public IA: home = three featured **case studies** (one lead, two supporting; product cover or client plate; architecture diagrams stay on the case study; no Graph/Vision promo rows — slim hub covers those); hero desktop **60/40** with two primary CTAs (`/work`, Ask AI Dock); `/work` = full filterable index (sticky filter rail); `/profile` = person page (skill radar and matrix, then employer-grouped experience); case study = meta + title + `businessImpact` + metric cards + Copy/Ask + product image when present + Six-Beat (architecture diagram only in Evidence). Avoid demo/playground wording in UI chrome.
- `/graph` = ECharts 2D knowledge graph (single static first paint of server `x`/`y`; Lengthen edges is user-triggered); Project `slug` click opens `/work/{slug}`; mobile default Core density + Graph/List. No browser → Neo4j Bolt; no sigma.js / echarts-gl unless requested.
- `/resume.html` uses site theme tokens (lighting + `data-style` + optional accent) and follows site preference; employer-grouped experience, header languages, capped certs/impact, and Print/Save PDF keep themed colors, layout, and portrait (`print-color-adjust: exact`) — turn on Background graphics in the browser print dialog if fills look flat.
- Shell: primary **Work · Profile · Graph**; More holds Vision · Contact; Chat opens via Ask FAB / mobile tab (Ask dock), not a header nav item; Admin footer-only. ≤719px: bottom tab bar Work · Profile · Chat · Graph replaces the Ask FAB; hamburger opens an overlay drawer with focus-trap. Desktop Ask FAB (a `<button>`) opens the **Ask dock** — a non-modal right drawer (`shared/ask-dock.component`) that reuses `features/chat/chat-panel.component` and shares the thread globally via `core/chat-session.service.ts`; Ask FAB is on every public page except `/admin/**` (including `/graph`). Case study pages register `setPageContext` for the “Tell me about {title}” chip.
- Chat Voice UX: icon-only mic (`Ctrl/⌘+M`), Silero VAD silence auto-stop (RMS fallback) + 45 s cap + clock, barge-in while Speak, STT locale follows the UI language switcher, 2 s review countdown before auto-send (toggle persisted), Retry transcription reuses the last blob. Mic/STT → `features/chat/voice-capture.service.ts`; Speak/TTS/barge-in → `speak-controller.service.ts` (panel-scoped providers); `chat-panel.component` stays the UI facade. Speak opens a full-viewport stage with the electric-blue aura orb (raymarch filaments, HUD rings, voice envelope); stick one TTS backend + one browser voice for the whole answer. Ctrl/Cmd+K command palette. Theme preference is System / Light / Dark; default palettes are JARVIS blue (ice surfaces + navy ink in light, royal navy in dark; tokens `--accent` / `--accent-deep` / `--accent-ice`). Public chrome includes an Appearance panel: styles `modern` | `simple` | `luxe` (`data-style`, persist `ai-portfolio-style`) and an optional accent color picker that derives a palette (persist `ai-portfolio-accent`); high contrast clears custom accent overrides. `/resume.html` follows the same keys. Home hub is a slim rail after a three-stat proof strip; avatar and role sit in the hero. Hide public chrome on `/admin/**`. Layout tokens: `--page-max` / `.page-shell` (see `docs/system/frontend.md`).
- `/vision`: tunables live in `features/vision/vision.config.ts`. `stop()` and engine swaps call `releaseEngine()` (worker `dispose` → `disposed`, then `terminate`; main sessions `YoloSession.dispose()`; Hands `HandsSession.dispose()`). “Both” loads detect and pose and alternates them per frame. Details shows a typed GPU row (`GpuFallback`) and stays open beside the stage at ≥960px; the privacy line sits in the empty canvas. Face and Hands stay main-thread, capped by `faceMinIntervalMs` / `handsMinIntervalMs`. Karma: `cd apps/web && npx ng test --watch=false --browsers=ChromeHeadless`.
- Nginx must serve `/ort/*.mjs` as `application/javascript` (ORT `import()`). `scripts/verify_hardening.py` asserts this. After a bind-mounted nginx edit: `docker compose exec nginx nginx -s reload`.

## Local demo

- Compose site: `http://localhost:18080` (`NGINX_PORT`)
- Verify: `python scripts/verify_all.py`
- E2E: `cd e2e && npm test` (force `ai_portfolio_locale=en` in smoke `beforeEach`; install Chromium if needed: `npx playwright install chromium`)
- After seed/schema **or web/nginx** code changes: `docker compose up -d --build` the affected services (not bare `restart`)

## Docs index

Start at [docs/README.md](docs/README.md). Closed sprints: [docs/planning/done/improvement-plan_2026-09-20.md](docs/planning/done/improvement-plan_2026-09-20.md). Ask-first Epics 1–6 (closed): [docs/planning/done/ask-first-backlog_2026-09-22.md](docs/planning/done/ask-first-backlog_2026-09-22.md). Interview trade-offs: [docs/planning/done/blueprint-alignment_2026-09-20.md](docs/planning/done/blueprint-alignment_2026-09-20.md). Schema patches: [docs/ops/runbook.md](docs/ops/runbook.md#schema-changes-alembic--patches). Doc moves: skill `maintain-docs` + rule `docs-layout`.
