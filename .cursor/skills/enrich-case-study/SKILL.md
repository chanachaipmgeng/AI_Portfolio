---
name: enrich-case-study
description: >-
  Import or refresh an AI_Portfolio Six-Beat case study and skills from another
  local project (e.g. eticket, mySkill-X, zeeme-plus). Use when the user asks to add experience, sync
  skills from another repo, prepare intake for a case study, or enrich GraphRAG
  grounding from an external codebase.
---

# Enrich case study from another project

## Read first

1. [docs/ops/case-study-intake.md](../../docs/ops/case-study-intake.md) — required fields + YAML template  
2. Existing seeds in `apps/api/app/persistence/postgres/seed_catalog/` (profile / skills / projects) — match tone (Situation / Task / Action / Result); `seed.py` only has ensure helpers.  
3. Source project: prefer `docs/SYSTEM.md`, `AGENTS.md`, `.cursor/skills/*/SKILL.md`

## Steps

1. **Discover** — skim source docs for product, role, stack, hard rules, measurable numbers. Never invent metrics.  
2. **Draft** — fill the intake YAML (English CMS body). Mark confidentiality gaps. Avoid “demo / playground / interview story” wording in titles, captions, and lessons.  
3. **Skills** — reuse slugs from `_ensure_skills` when possible; add new `(name, slug, category)` only when needed. Categories in use: Frontend · Backend · Data · AI · DevOps · QA · Security · **Leadership**. Do not add an Integrations bucket — payment and realtime skills use **Backend**. Profile UI merges Data+AI → **AI/Data**, QA → **DevOps**, and any leftover Integrations → **Backend** for the competency matrix; skills must be linked to a published project or they will not appear in facets/graph.  
4. **Browse metadata** — set `category`, `client`, `period`, `gallery`, and a strong English **`businessImpact`** one-liner (HR/executive). Case study page shows: meta → **title** → `businessImpact` → top-3 metric cards → gallery → Six-Beat beats (no duplicate H1/metrics strip in `app-six-beat`). Keep `featured` / `featuredRank` for home only — do **not** add Graph/Vision promo cards into home featured (hub already covers them).  
5. **Seed or CMS** — prefer a new/updated dict in `seed_catalog/projects.py` (and skill tuples in `skills.py`) then `_ensure_project` via `ensure_sample_portfolio`; Admin CMS for one-off edits (includes `businessImpact` field). Rebuild API after seed edits (`compose up -d --build api`).  
6. **Artifacts** — titles/captions matter for GraphRAG even without images; add SVG under `apps/web/public/assets/` if safe (UTF-8 XML only — no cp1252).  
7. **Profile** — add at most one experience/about bullet if the role story is new; keep ADR-013 (EN body, optional `i18n.th`). Avatar via Admin media → `avatarUrl`.  
8. **Sync** — API rebuild or Admin Retry until `SYNCED`; confirm `/work/{slug}`, `/work` filters, and a chat ask cite the project.  
9. **Docs** — link the example in `case-study-intake.md` if it is a lasting seed.

## Hard constraints

- PostgreSQL remains source of truth; Neo4j is derived.  
- No Kafka / pgvector migration / Genkit-as-RAG-core unless the user explicitly asks.  
- Do not commit secrets, PRD paths with credentials, or customer PII.  
- Commit/push only when the user asks.
- For **AI_VISION / IVAP**: refresh `ai-vision-detection-pipelines` from public docs/SLO only; keep `/vision` Face on-device; Admin Face Login uses JSONB descriptors (not InsightFace weights).

## AI_Portfolio self quick map (this monorepo)

| Source signal | Portfolio field |
|---|---|
| Hybrid GraphRAG chat + Admin CMS + ECharts 2D `/graph` + on-device `/vision` | title / summary |
| PG SoT → BackgroundTasks Neo4j sync; Redis semantic cache + rate limits | methodology |
| Densified `contextText` (`Grounding: v2`), `gemini-embedding-001` 768-d, fail-closed google embeds | methodology / lessons |
| Semantic cache ≥ 0.92; chat 5 req/min/IP; ECharts 2D (not WebGL FPS) | quantifiedResults |
| Angular 19, FastAPI, Neo4j, Redis, Gemini, Docker, Playwright | skillSlugs |
| Independent R&D | client |
| Applied AI & Knowledge Graph | category |
| `AGENTS.md` + `docs/system/architecture.md` + OpenAPI | problemContext backbone |

Portfolio slug: **`graph-rag-portfolio-platform`** · cover `architecture-overview.svg`.

## eTicket quick map

| Source signal | Portfolio field |
|---|---|
| Planetarium seat booking + QR pay | title / summary |
| Hold `pending`/`paid`; release deletes tickets | methodology / lessons |
| `PAYMENT_TIMEOUT_SECONDS` ≈ 10 min | quantifiedResults |
| Angular 17 Web + FastAPI + SQL Server + CPW | skillSlugs |
| Venue / operator | client |
| Booking platform | category |
| `docs/SYSTEM.md` | problemContext + methodology backbone |

## ZeemePlus quick map (`D:\Project\myHR\zeeme-plus`)

| Source signal | Portfolio field |
|---|---|
| myHR mobile ESS WebView (ZeemePlus) — time, leave, docs, welfare, mySOS, partner hub | title / summary |
| Angular 15 + Ionic 6; `NativeMobileService` Android/iOS bridge (face timestamp, PIN, files) | methodology |
| Dual JWT (Zeeme + myHR) + Azure AD sign-in; AuthGuard; ngx-translate EN/TH | methodology / skillSlugs |
| ~77 `src/app/company/` feature folders; backend-driven menus | quantifiedResults / problemContext |
| GitLab CI → artifact → nginx (`zeemeplus.myhr.co.th` / `-dev`) | methodology / period |
| ECharts + WebSocket emergency dashboards; Syncfusion STT on SOS follow-up | skillSlugs |
| myHR Corporation Limited | client |
| Enterprise HR / Mobile ESS | category |
| README + `.gitlab-ci.yml` + `company/` routes (no SYSTEM.md) | problemContext backbone |

**Do not seed:** Maps/Syncfusion license keys, GitLab tokens, company UUID allowlists, partner static tokens, internal API auth internals, PII redirect patterns.

Portfolio slug: `zeeme-plus-mobile-ess` · cover `architecture-zeemeplus.svg`.

## myHRPLUS v4 quick map

Source: team-training manual (September 2026), not a second home feature. Slug **`myhrplus-v4-migration`** (`featured: false`). `enterprise-hr-dashboard` stays the featured myHRPLUS card.

| Source signal | Portfolio field |
|---|---|
| ESS Angular 14→22, API PLUS, JBoss backoffice, one domain | title / summary |
| Train the programmer team on MR gates and which repo deploys which runtime | roleScope / lessons |
| 3 repos; 26 NgModules → 13 route files; screen catalog ~160 | quantifiedResults |
| Signals, zoneless, esbuild, ngx-translate, ng-bootstrap, Syncfusion, Spring Boot 2.7, Maven, Tailwind, GitLab CI, Kaniko, Playwright, Vitest, gitleaks | skillSlugs |
| myHR Corporation Limited | client |
| Enterprise Platform | category |
| `architecture-myhrplus-v4.svg` | cover |

**Do not seed:** lab hostnames, IP addresses, `/opt` paths, GitLab CI variable names, JDBC / `*service.xml`, or secrets.

## SentinelVision quick map (`D:\Project\myProject\SentinelVision`)

Slug **`sentinelvision-attendance`** (`featured: false`). Home featured stays capped at 5.

| Source signal | Portfolio field |
|---|---|
| Walk-up face attendance, watchlist, door zones, visitors, events | title / summary |
| Angular 20 console + FastAPI + InsightFace `buffalo_l` 512-d + dual pgvector HNSW | methodology |
| Production on the measured two-GPU host: quad, 3 GPU workers/process; Face Core measured and not used there | methodology / lessons |
| Dense rush 24 kiosks; one person/kiosk 32; ~18,000 identifies / 20 min at 24; ~35k faces/company still inside SLO at 16 kiosks | quantifiedResults |
| Dhurakij Pundit University (DPU) | client |
| Workforce Biometrics | category |
| `architecture-sentinelvision.svg` | cover |

**Do not seed:** hostnames, IP addresses, `.env`, embeddings, or production screenshots.
