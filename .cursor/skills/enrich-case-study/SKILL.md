---
name: enrich-case-study
description: >-
  Import or refresh an AI_Portfolio Six-Beat case study and skills from another
  local project (e.g. eticket). Use when the user asks to add experience, sync
  skills from another repo, prepare intake for a case study, or enrich GraphRAG
  grounding from an external codebase.
---

# Enrich case study from another project

## Read first

1. [docs/case-study-intake.md](../../docs/case-study-intake.md) — required fields + YAML template  
2. Existing seeds in `apps/api/app/persistence/postgres/seed.py` — match tone (Situation / Task / Action / Result)  
3. Source project: prefer `docs/SYSTEM.md`, `AGENTS.md`, `.cursor/skills/*/SKILL.md`

## Steps

1. **Discover** — skim source docs for product, role, stack, hard rules, measurable numbers. Never invent metrics.  
2. **Draft** — fill the intake YAML (English CMS body). Mark confidentiality gaps. Avoid “demo / playground / interview story” wording in titles, captions, and lessons.  
3. **Skills** — reuse slugs from `_ensure_skills` when possible; add new `(name, slug, category)` only when needed.  
4. **Browse metadata** — set `category`, `client`, `period`, and `gallery` (`[{url, altText, caption}]`) so `/work` cards + slideshow work; keep `featured` / `featuredRank` for home only.  
5. **Seed or CMS** — prefer `_ensure_project` in `seed.py` for durable content; Admin CMS for one-off edits. Rebuild API after seed edits (`compose up -d --build api`).  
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
