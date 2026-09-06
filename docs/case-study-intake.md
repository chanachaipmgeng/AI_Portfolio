# Case study intake (for other projects)

Use this when adding experience from another codebase (for example `D:\Project\myProject\eticket`) into **AI_Portfolio** so GraphRAG chat, featured home cards, and Six-Beat pages stay complete.

Agents: follow [`.cursor/skills/enrich-case-study/SKILL.md`](../.cursor/skills/enrich-case-study/SKILL.md).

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
| `featured` / `featuredRank` | Home recruiter-scan gate | Optional (default featured) |
| Profile bullets | `profile_settings` experience/about | Optional — only if role story changes |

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
  Result: outcome + interview-ready lesson (without inventing metrics).
skillSlugs: [angular, fastapi, sql-server, playwright]
artifacts:
  - title: Public architecture sketch
    kind: diagram   # image | diagram | code | link
    url: /assets/architecture-….svg
    caption: Browser never sees secrets; describe the safe story.
featured: true
featuredRank: 5
```

## How to land it in this repo

1. Add/update skills + `_ensure_project(...)` in [`apps/api/app/persistence/postgres/seed.py`](../apps/api/app/persistence/postgres/seed.py) **or** create via Admin CMS (`/admin/projects`).  
2. Add public diagram under `apps/web/public/assets/` when you have a non-confidential sketch.  
3. Rebuild/restart API so seed refresh + Neo4j sync run (`neo4j_sync_status` → SYNCED).  
4. Spot-check: `/work/{slug}`, home featured, `/chat` question about the product, graph nodes for new skills.  
5. Update this intake note / roadmap only if the wave is material.

Do **not** paste production `.env`, payment keys, or customer data into seed or Neo4j.

## Example already mapped

| Source | Portfolio slug |
|---|---|
| `D:\Project\myProject\eticket` (Planetarium booking — Angular + FastAPI + SQL Server + CPW QR) | `planetarium-eticket-booking` |
| `D:\Project\myProject\AI_VISION` (IVAP multi-tenant CCTV analytics — Angular 21 + FastAPI + GPU workers) | `ai-vision-detection-pipelines` |
| `D:\Project\myProject\DGF` (YNEX enterprise ops SPA — Angular 17 + 7 modules + 4 microservice APIs) | `dgf-enterprise-ynex` |

See seed entries and covers `architecture-eticket.svg` / `architecture-vision.svg` / `architecture-dgf.svg`. Portfolio `/vision` is the public browser YOLO demo for the IVAP story.
