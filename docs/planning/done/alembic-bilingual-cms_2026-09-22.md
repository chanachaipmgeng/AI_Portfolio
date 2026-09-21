# Alembic + bilingual CMS (Epic 4)

**Status:** Shipped — Admin TH overlay + Alembic `0002` dual-run  
**Updated:** 2026-09-22

## Shipped

- Alembic: `0001_baseline` + `0002_projects_i18n` (idempotent `ADD COLUMN IF NOT EXISTS`)
- Startup: `create_all` → `schema_patches` → `run_alembic_upgrade()` (Docker copies `alembic.ini` + `alembic/`)
- `projects.i18n` JSONB + Pydantic `ProjectI18n` on public + Admin `ProjectWrite`
- Admin project edit: **Thai display overlay** section (title / summary / Six-Beat fields)
- Case study page prefers `i18n.th` when locale is Thai
- Seed overlay for `graph-rag-portfolio-platform`
- OpenAPI `ProjectWrite.i18n` + contract verify

## Dual-run note

Patches remain the safety net until an explicit cutover removes `PATCH_STATEMENTS`.
Manual: `cd apps/api && alembic upgrade head` (Compose API does this on startup).

## Open (later)

- Full bilingual CMS fields (separate EN/TH columns) — not required while overlays suffice
- Drop `schema_patches` after every long-lived volume has stamped through `0002`
