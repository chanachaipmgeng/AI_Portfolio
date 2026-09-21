# Alembic + bilingual CMS (Epic 4)

**Status:** Partial — dual-run baseline + TH overlays  
**Updated:** 2026-09-22

## Shipped

- Alembic scaffold: `apps/api/alembic.ini`, `alembic/env.py`, `0001_baseline` (empty upgrade)
- `projects.i18n` JSONB + Pydantic `ProjectI18n`
- Case study page prefers `i18n.th` when locale is Thai
- Seed overlay for `graph-rag-portfolio-platform`

## Open

- Admin CMS editor for `i18n.th`
- Cutover from `schema_patches`-only to Alembic revisions
- OpenAPI + contract verify for `i18n` field
