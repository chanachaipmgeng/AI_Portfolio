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
2. **Draft** — fill the intake YAML (English CMS body). Mark confidentiality gaps.  
3. **Skills** — reuse slugs from `_ensure_skills` when possible; add new `(name, slug, category)` only when needed.  
4. **Seed or CMS** — prefer `_ensure_project` in `seed.py` for durable demo content; Admin CMS for one-off edits.  
5. **Artifacts** — titles/captions matter for GraphRAG even without images; add SVG under `apps/web/public/assets/` if safe.  
6. **Profile** — add at most one experience/about bullet if the role story is new; keep ADR-013 (EN body, optional `i18n.th` about only).  
7. **Sync** — API restart or Admin Retry until `SYNCED`; confirm `/work/{slug}` and a chat ask cite the project.  
8. **Docs** — link the example in `case-study-intake.md` if it is a lasting seed.

## Hard constraints

- PostgreSQL remains source of truth; Neo4j is derived.  
- No Kafka / pgvector migration / Genkit-as-RAG-core unless the user explicitly asks.  
- Do not commit secrets, PRD paths with credentials, or customer PII.  
- Commit/push only when the user asks.

## eTicket quick map

| Source signal | Portfolio field |
|---|---|
| Planetarium seat booking + QR pay | title / summary |
| Hold `pending`/`paid`; release deletes tickets | methodology / lessons |
| `PAYMENT_TIMEOUT_SECONDS` ≈ 10 min | quantifiedResults |
| Angular 17 Web + FastAPI + SQL Server + CPW | skillSlugs |
| `docs/SYSTEM.md` | problemContext + methodology backbone |
