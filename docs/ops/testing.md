# Testing & improve matrix

Post-v1 regression guide for AI_Portfolio. Run against Compose (`BASE_URL`, default `http://localhost:18080`).

## How to run automated smoke

```bash
docker compose up --build -d
python scripts/verify_all.py
```

Individual scripts:

| Script | Area |
|---|---|
| `scripts/verify_health.py` | Health + dependency fields |
| `scripts/verify_schema.py` | Mapped model columns vs live Postgres (catches a missing `schema_patches` entry) |
| `scripts/verify_contract.py` | `contracts/openapi.yaml` vs the schema FastAPI actually serves |
| `scripts/verify_projects.py` | Public projects + Six-Beat seed, work-index facets/filters, cover & slideshow media (SVGs must be valid UTF-8 XML) |
| `scripts/verify_graph.py` | Graph workspace contract |
| `scripts/verify_vector_index.py` | Neo4j `project_embedding` / `skill_embedding` present, expected dim (768 if Google key else 64), state ONLINE/POPULATING |
| `scripts/verify_chat.py` | SSE stream + cache + 429 |
| `scripts/eval_chat.py` | Golden set in `docs/artifacts/eval/questions.json` (retrieval, citation, Thai script). Not in `verify_all` — it spends the chat rate bucket |
| `scripts/verify_admin_sync.py` | Admin login + sync status |
| `scripts/verify_hardening.py` | Headers, cache, chat/auth limits |
| `scripts/verify_redis_limit.py` | Redis limiter via edge URL |

Pass criteria: `verify_all.py` exits **0**.

## Unit tests

| Where | Command | Covers |
|---|---|---|
| `apps/api/tests` | `cd apps/api && python -m pytest` | WRRF fusion + canonical ids, rerank order, semantic-cache entry scoring, suggestion parsing, prompt registry, rate-limit copy, face cosine, **chat stream event order**, **project_write** |
| `apps/web/src/**/*.spec.ts` (Karma + Jasmine, ChromeHeadless) | `cd apps/web && npx ng test --watch=false --browsers=ChromeHeadless` | `yolo-core` letterbox / ladder / stride / NMS / parsers, `clampScore`, `cameraErrorKey` |

Karma stays the web runner (no Vitest migration — see “Explicitly out of v1”).

## Browser screenshot report (HTML)

Full visual tour of public + admin screens (with checks) writes:

- `docs/artifacts/test-report/index.html`
- `docs/artifacts/test-report/screenshots/*.png`
- `docs/artifacts/test-report/results.json`

```bash
cd e2e
BASE_URL=http://localhost:18080 ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=change-me npm run test:report
```

Open `docs/artifacts/test-report/index.html` in a browser. Vision camera inference remains manual-only (UI is covered).

## UI guide (screenshots + PDF)

Interactive capture tour (public routes, Appearance Look / contrast / styles, theme/locale/filter/graph/Ask-dock/Speak-stage clicks, mobile, admin) writes:

- `docs/artifacts/ui-guide/index.html`
- `docs/artifacts/ui-guide/screenshots/*.png`
- `docs/artifacts/ui-guide/results.json`
- `docs/artifacts/ui-guide/AI-Portfolio-UI-Guide.pdf` (via `test:guide:pdf`)

```bash
cd e2e
npm ci
npx playwright install chromium
# PowerShell:
$env:BASE_URL='http://localhost:18080'
$env:ADMIN_EMAIL='admin@example.com'
$env:ADMIN_PASSWORD='change-me'
npm run test:guide:all
```

`test:guide` captures only; `test:guide:pdf` rebuilds the PDF from the latest HTML + PNGs (pdf-lib + system Thai-capable TTF).
## CI

GitHub Actions (`.github/workflows/ci.yml`) on `push` / `pull_request` to `master`:

1. **Angular production build** (`apps/web`)
2. **API compile + import** (`apps/api`)
3. **Compose smoke** ? `docker compose up --build` then `python scripts/verify_all.py`
4. **Playwright e2e** — `e2e/` Chromium: smoke routes, Ask dock Ask, Thai Ask, dock composer auto-ask, case-study TOC, mobile tab bar, Ctrl+K palette, profile sub-nav, theme cycle, chat export, graph Jump to project, admin hub/login, face sign-in control (no webcam required), **admin-media** upload, vision COOP/COEP, vision Start camera (running state or readable error). Assertions on `@defer` content scroll the heading into view first (`scrollIntoViewIfNeeded`).

Local equivalent:

```bash
cp .env.example .env
docker compose up --build -d
python scripts/verify_all.py
cd e2e && npm ci && npx playwright install chromium && \
  BASE_URL=http://localhost:18080 ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=change-me npm test
```

## Section indexes

| Section | Detail matrix |
|---|---|
| API / Chat / Sync | [api.md ? Test & improve](../system/api.md#test--improve) |
| Frontend | [frontend.md ? Test & improve](../system/frontend.md#test--improve) |
| Data / Sync | [data-model.md ? Test & improve](../system/data-model.md#test--improve) |
| Security / Edge | [security.md ? Test & improve](../system/security.md#test--improve) |
| Ops | [runbook.md](./runbook.md) |

## Manual checklist (cross-cutting)

- [ ] `/` hero Ask opens the Ask dock; case study shows On this page + Copy link; `/work` Grid/List; ≤390px tab bar (no Ask FAB); Ctrl+K palette; profile sub-nav; theme cycle; chat Export; graph Jump to project
- [ ] `/` EN|TH toggle sets `html[lang]` and flips nav chrome; featured hover plays muted `previewVideoUrl` when present; Look panel high-contrast sets `html[data-contrast=high]`
- [ ] `/work/graph-rag-portfolio-platform` six beats visible; View-source has JSON-LD
- [ ] `/graph` interactive ECharts 2D; **By type** / **Lengthen edges** / Labels controls; click Project node opens `/work/{slug}`; empty state if no nodes
- [ ] Ask dock streams tokens; early status before first token; Stop aborts stream; safe markdown in assistant bubble; follow-up chips after `suggestions`; Project citation preview links to `/work/{slug}`; Voice (Gemini when `GOOGLE_API_KEY`, else Whisper/`OPENAI_API_KEY`, else Web Speech) auto-asks after transcript + Speak; multi-chunk Speak stays on one TTS backend (`X-TTS-Provider` / `provider`) and one browser voice; `locale` (+ optional `history`) sent with Ask; Thai Ask yields Thai script (or readable 429); 429 message readable in bubble; SSE error readable
- [ ] Public shell: primary Work · Profile · Graph; Chat via Ask FAB / mobile tab (Ask dock); More holds Vision/Contact; Admin in footer only; hamburger under ~720px; skeleton loaders; Six-Beat evidence lightbox; Ask FAB available on `/graph`; footer email/GitHub/LinkedIn come from `SiteContentService` / profile; mesh field sits behind public content and is absent on `/admin/**` and high contrast
- [ ] `/work`: filter rail + cards visible without scrolling on desktop; Clear filters scoped to filter form when active strip also shows Clear
- [ ] `/vision` (Compose URL): camera, worker mode smooth, dropped frames rise under load; meters show GPU line (WebGPU or fallback reason) / COOP/COEP / SAB path (Details disclosure on narrow); pose/**both** (boxes and skeleton together)/**face** overlay modes available; Start → Stop ×20 keeps the worker WASM heap flat; denied camera shows the typed copy, not a DOMException string; Face gallery stays local (IndexedDB)
- [ ] `/admin/login`: no public banner/footer; View site link; password login + Face Sign-in; hub Enroll face / Clear face after password login
- [ ] `/admin`: login → hub; projects sync badge PENDING→SYNCED; Retry on FAILED; CMS nav only (`aria-label=CMS`)
- [ ] `/admin`: chat feedback list; **Apply feedback policy** refreshes penalties (soft-reweight, not training)
- [ ] `/admin/media`: upload PNG fixture; list shows asset; `/media/...` returns 200
- [ ] `/admin/profile`: edit headline; public `GET /api/v1/profile` reflects change
- [ ] `/resume.html`: shows name/experience from profile API; Selected impact lists published projects with metrics blurbs
- [ ] Unknown path redirects to home; unauth `/admin` ? login
- [ ] Admin Skills / Profile / project Edit forms load after login

## Explicitly out of v1

These are **not** deferred backlog — they stay out of scope (see [roadmap.md](../planning/done/roadmap_2026-09-20.md)):

- Kafka / Debezium CDC (ADR-003 — lean BackgroundTasks)
- Separate hosted vector DB product (Neo4j native vector indexes cover dense retrieve)
- S3/CDN transforms, multi-admin roles, WYSIWYG
- Full fine-tune / training cluster (feedback apply = Redis soft-reweight only)
- Karma → Vitest migration (Frontend Blueprint equivalent)
- Prometheus `/metrics` (optional Compose profile — not default demo)
- Hands → chat Speak / `/graph` via GestureBridge (shipped behind preference; keep off unless demoing)

## Closed (was P2)

- Neo4j vector indexes + `queryNodes` dense retrieve (scan fallback)
- Broader Playwright coverage (`chat-flow`, `admin-flow`, `admin-media`, `vision-isolation`)
- Full CMS media + profile (Phase 8)
- Micro-interactions + deferred wow (pose/SAB/TTS/server FA2/hover video/feedback loop)
- Public EN/TH locale toggle + chat `locale` (ADR-013)
- Rich GraphRAG grounding (Six-Beat/Person/evidence) + Gemini model cascade on 429
- Screenshot tour refresh includes TH home, graph Lengthen-edges / Labels, admin new + Apply feedback ? see [qa-punch-list.md](../planning/done/qa-punch-list_2026-09-19.md)
