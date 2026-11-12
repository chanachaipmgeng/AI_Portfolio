# Case study intake (for other projects)

Use this when adding experience from another codebase (for example `D:\Project\myProject\eticket`) into **AI_Portfolio** so GraphRAG chat, featured home cards, the `/work` index, and Six-Beat pages stay complete.

Agents: follow [`.cursor/skills/enrich-case-study/SKILL.md`](../../.cursor/skills/enrich-case-study/SKILL.md).

## What AI_Portfolio needs

| Field | Where it lands | Required? |
|---|---|---|
| `slug` | Project URL `/work/{slug}` | Yes — kebab-case, unique |
| `title` | Home + case study + graph label | Yes |
| `summary` | Cards + dense retrieve | Yes — 1–2 sentences |
| `problemContext` | Six-Beat Situation | Yes |
| `roleScope` | Six-Beat Task / your ownership | Yes |
| `methodology` | Six-Beat Action / stack decisions | Yes |
| `quantifiedResults` | Metrics strip — `{label, value, unit?}` × 2–4 | Yes — prefer measurable |
| `lessonsLearned` | Six-Beat Result / takeaway | Yes |
| `skillSlugs` | Graph edges Skill→Project | Yes — reuse existing or add new |
| `artifacts` | Evidence titles/captions (diagram/link/image) | Strongly recommended |
| `coverImageUrl` / `previewVideoUrl` | Home featured media | Optional |
| `category` / `client` / `period` | `/work` filters + card meta | Recommended |
| `gallery` | Slideshow slides `{url, altText?, caption?}` | Recommended (falls back to cover) |
| `featured` / `featuredRank` | Home featured gate (max 5) | Optional (default featured) |
| Profile bullets / `avatarUrl` | `profile_settings` payload | Optional — only if role story or headshot changes |

CMS body stays **English** (ADR-013). Thai chrome is separate; do not duplicate full Six-Beat into `i18n` unless asked.

## Prepare in the source project

Put a short brief in that repo (or paste into chat) covering:

1. **One-line product** — who uses it, what problem it solves  
2. **Your role** — lead / full-stack / FE only; what you owned  
3. **Stack** — languages, frameworks, DB, queues, payment/IdP, deploy  
4. **Hard problems** — race conditions, timeouts, multi-tenant, seat hold, etc.  
5. **Numbers** — latency, hold window, concurrency, coverage, release cadence  
6. **Public artifacts** — diagrams, OpenAPI, E2E docs (no secrets, no customer PII)  
7. **Confidentiality** — what must stay private (internal URLs, keys, client names)

Good source docs to point agents at: `docs/SYSTEM.md`, `AGENTS.md`, `.cursor/skills/*/SKILL.md`, OpenAPI, E2E guides.

## Six-Beat draft template (copy/fill)

```yaml
slug: my-product-platform
title: Short Product Name (Context)
summary: >
  One or two sentences for cards and embeddings.
problemContext: >
  Situation: who hurt, what constraint, why software.
roleScope: >
  Task: your title + ownership boundary.
methodology: >
  Action: architecture choices, key modules, integrations, ops.
quantifiedResults:
  - { label: Seat hold / QR TTL, value: "10", unit: minutes }
  - { label: API + Web, value: "2", unit: services }
  - { label: Environments, value: "DEV/UAT/PRD", unit: branches }
lessonsLearned: >
  Result: outcome and takeaway (without inventing metrics).
skillSlugs: [angular, fastapi, sql-server, playwright]
category: Booking & Payments
client: Planetarium venue operator
period: 2024
gallery:
  - url: /assets/architecture-….svg
    altText: High-level booking topology
    caption: Booking and payment topology
artifacts:
  - title: Booking topology
    kind: diagram   # image | diagram | code | link
    url: /assets/architecture-….svg
    caption: Public architecture only — production secrets stay private.
featured: true
featuredRank: 5
```

## How to land it in this repo

1. Add/update skills in [`seed_catalog/skills.py`](../../apps/api/app/persistence/postgres/seed_catalog/skills.py) and a project dict in [`seed_catalog/projects.py`](../../apps/api/app/persistence/postgres/seed_catalog/projects.py) (wired by `ensure_sample_portfolio` in [`seed.py`](../../apps/api/app/persistence/postgres/seed.py)) **or** create via Admin CMS (`/admin/projects`).  
2. Add public diagram under `apps/web/public/assets/` when you have a non-confidential sketch (**UTF-8** SVG XML).  
3. Rebuild API so seed refresh + Neo4j sync run (`docker compose up -d --build api` → `neo4j_sync_status` SYNCED).  
4. Spot-check: `/work`, `/work/{slug}`, home featured, `/profile` skill chips, Ask dock about the product, graph nodes for new skills.  
5. Update this intake note / roadmap only if the wave is material.

Do **not** paste production `.env`, payment keys, or customer data into seed or Neo4j.

## Example already mapped

| Source | Portfolio slug | Home featured (rank) |
|---|---|---|
| **This repo** `AI_Portfolio` (GraphRAG chat + Neo4j vectors + ECharts 2D graph + Admin CMS) | `graph-rag-portfolio-platform` | Yes (3) |
| `D:\Project\myProject\eticket` (Planetarium booking — Angular + FastAPI + SQL Server + CPW QR) | `planetarium-eticket-booking` | Yes (5) |
| `D:\Project\myProject\AI_VISION` (IVAP multi-tenant CCTV analytics — Angular 21 + FastAPI + GPU workers) | `ai-vision-detection-pipelines` | Yes (2) |
| myHR / enterprise HR dashboard case | `enterprise-hr-dashboard` | Yes (1) |
| `D:\Project\myHR\mySkill-X` (synto HRD — Angular 21 Nx + Syncfusion + 6 feature libs) | `myskill-x-hrd` | Yes (4) |
| `D:\Project\myProject\DGF` (YNEX enterprise ops SPA — Angular 17 + 7 modules + 4 microservice APIs) | `dgf-enterprise-ynex` | `/work` only |
| `D:\Project\myHR\zeeme-plus` (ZeemePlus mobile ESS — Angular 15 + Ionic + native WebView bridge) | `zeeme-plus-mobile-ess` | `/work` only |
| Testing / CI-CD automation case | `testing-cicd-automation` | `/work` only |
| myHRPLUS v4 team-training manual (ESS Angular 22 + Spring API PLUS + JBoss backoffice) | `myhrplus-v4-migration` | `/work` only |
| `D:\Project\myProject\myAssets-office` (SmartAsset — Angular 22 + FastAPI + PostGIS RLS) | `smartasset-analytics` | `/work` only |
| `D:\Project\myProject\ai-core-service` (shared AI backend — gateway, face, vision, registry, mgmt BFF) | `ai-core-service-platform` | Yes (1) |
| `D:\Project\myProject\SentinelVision` (face attendance, watchlist, and access — Angular 20 + FastAPI + InsightFace/pgvector) | `sentinelvision-attendance` | Yes (2) |
| `D:\Project\myProject\myTask` (Man-day Scorecard — Angular 22 + NestJS + PostgreSQL) | `manday-scorecard` | `/work` only |
| `D:\Project\myProject\multi-agent` (Hermes multi-agent delivery workspace) | `enterprise-multi-agent-workspace` | `/work` only |

Home featured is capped at **5**. Profile experience SoT (bullets + `logoUrl`) lives in seed catalog `PROFILE_PAYLOAD` and must stay aligned with `apps/web/src/app/data/profile.ts` and `apps/web/public/resume.html` fallback; employer marks use `/assets/employers/*.svg` (or Admin-uploaded media).

See seed entries and covers `architecture-overview.svg` / `architecture-eticket.svg` / `architecture-vision.svg` / `architecture-dgf.svg` / `architecture-myskillx.svg` / `architecture-zeemeplus.svg` / `architecture-myhrplus-v4.svg` / `architecture-smartasset.svg` / `architecture-sentinelvision.svg`. Portfolio `/vision` is the on-device YOLO + face-api companion for the IVAP story; Admin Face Login stores a face-api descriptor as JSONB (not InsightFace/pgvector).

## ai-core ecosystem notes

Three ecosystem case studies (ai-core, myTask, multi-agent) live in `seed_catalog/projects_ecosystem.py` (merged into `PROJECT_SPECS`). SentinelVision stays the existing `sentinelvision-attendance` seed in `projects.py` (now featured rank 2 with the `ai-core` skill). Home featured is now ai-core (1), SentinelVision (2), IVAP (3), myHRPLUS dashboard (4), portfolio (5); eTicket and mySkill-X moved to `/work` only. The shared skill node `ai-core` links every product that calls the core, so `/graph` shows the ecosystem. Covers: `architecture-ai-core.svg`, `architecture-ecosystem.svg`, `architecture-mytask.svg`, `architecture-multi-agent.svg` (generated, UTF-8).

New client labels stay generic on purpose (no site names, IPs, internal tracker or Git host names, or people data). Do not copy server addresses from the SentinelVision load-test reports.

## IVAP / AI_VISION notes

- Prefer public numbers from `docs/slo.md` and architecture docs only — never invent metrics.
- Do **not** copy `.env`, customer InsightFace weights, tenant media, or proprietary pipeline code (`PORTFOLIO_HANDOFF.md`).
- Skill slugs often include `yolov8`, `insightface`, `face-api-js`, `triton`, `pgvector`, `redis` — pgvector is narrative of IVAP, not a GraphRAG migration in this monorepo.

## myHRPLUS v4 migration notes

Source is the September 2026 team-training manual (ESS Angular 22, API PLUS, JBoss backoffice). Seed slug `myhrplus-v4-migration` stays **off** the home featured set; `enterprise-hr-dashboard` remains the featured myHRPLUS card.

Public numbers already in the seed: Angular 14→22, 3 repositories, 26 NgModules → 13 route files, screen catalog ~160. New skill slugs linked only on this project: `ng-bootstrap`, `maven`, `kaniko`, `gitleaks`.

Do **not** copy lab hostnames, IP addresses, `/opt` deploy paths, GitLab variable names, JDBC files, or secrets into the seed, diagrams, or profile bullets. Cover fallback: `apps/web/public/assets/architecture-myhrplus-v4.svg` and `PROJECT_DIAGRAMS` in `site-content.ts`.

## SmartAsset Analytics notes

Source is `D:\Project\myProject\myAssets-office` (`docs/architecture.md`, `docs/user-guide/`). Seed slug `smartasset-analytics` stays **off** the home featured set (cap is 5).

Public numbers already in the seed: 7 device statuses, 4 roles, 4 Compose services, spreadsheet import up to 1,000 rows / 2 MB. New skill slug linked on this project: `postgis`.

Gallery screens under `apps/web/public/assets/smartasset/` are sample-data captures from the operator guide. The full 58-screen set stays in the product repo.

Do **not** copy hostnames, IP addresses, `/opt` deploy paths, `.env`, live customer counts, or production screenshots into the seed, diagrams, or profile bullets. Cover fallback: `apps/web/public/assets/architecture-smartasset.svg` and `PROJECT_DIAGRAMS` in `site-content.ts`.

## SentinelVision notes

Source is `D:\Project\myProject\SentinelVision` (`docs/ARCHITECTURE.md`, `docs/KIOSK-CAPACITY-GUIDE.md`). Seed slug `sentinelvision-attendance` stays **off** the home featured set (cap is 5).

Public numbers already in the seed: quad production layout (4 API processes, 3 GPU workers each) holds **24** dense rush-hour kiosks and **32** one-person kiosks inside a 550 ms p95 / 5% drop SLO; about **18,000** identifies in 20 minutes at 24 kiosks; gallery to about **35,000** faces per company still inside SLO at 16 kiosks. New skill slug linked on this project: `pgvector`.

Gallery screens under `apps/web/public/assets/sentinelvision/` are demo-seed captures from the local console (dashboard, security center, punch history, employee registry). The kiosk camera frame stays out of the gallery.

Do **not** copy hostnames, IP addresses, `.env`, face embeddings, webcam frames, or production screenshots into the seed, diagrams, or profile bullets. Cover fallback: `apps/web/public/assets/architecture-sentinelvision.svg` and `PROJECT_DIAGRAMS` in `site-content.ts`.
