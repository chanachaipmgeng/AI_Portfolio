---
name: sync-docs-openapi
description: Sync OpenAPI and docs after API or public UI changes in AI_Portfolio. Use when endpoints, ChatRequest fields, media limits, work/profile chrome, or public chrome behavior change, or when the user asks to update contracts/docs.
---

# Sync docs + OpenAPI

## Checklist

1. Diff code vs `contracts/openapi.yaml` (paths + schemas). Prefer typed FastAPI `response_model=` so `/openapi.json` is complete.
2. Update narrative: `docs/system/api.md`, and `docs/system/frontend.md` if UI-facing (`/work`, `/profile`, `/graph`, galleries, filters, nav IA, page-shell tokens, admin chrome, home 60/40 hero, case-study metric bar, Appearance panel, `/resume.html` theme/style/accent, `data/site-content.ts` / `SiteContentService`, Speak sticky `TtsRequest.provider`).
3. Data shape changes → `docs/system/data-model.md`; column patches → `docs/ops/runbook.md` § Schema changes; ADRs → `docs/system/architecture.md` (e.g. admin hides public shell; graph = ECharts 2D + Project slug click-through).
4. New shipped wave → archive under `docs/planning/done/topic_YYYY-MM-DD.md` (or update `planning/open/`); refresh `docs/README.md` tables. Use skill `maintain-docs`.
5. New e2e assertion → `docs/ops/testing.md` checklist (nav primary links, admin without public banner, `/graph` Project → case study).
6. Shell/layout-only changes: still update `docs/system/frontend.md` + `.cursor/rules/angular-web.mdc` / `AGENTS.md`; no OpenAPI change required.
7. Chat-specific: keep SSE event types (`status` / `meta` / `token` / `done` / `suggestions` / `error`), optional `history` (skips semantic cache / no `looking_cache`), STT schemas (`provider`: `gemini`|`whisper`|`none`), TTS `TtsRequest.provider` + `X-TTS-Provider` sticky Speak voice, separate chat vs STT vs TTS rate limits (STT default 10/min, TTS default 12/min, fixed window); mention markdown bubbles, `sup.cite`, Export, waveform, Stop, follow-ups, Voice auto-Ask, and densified grounding / `Grounding: v2` in frontend.md or data-model.md when retrieve packing changes.
8. Wave-3 chrome selectors to keep named when those surfaces change: `data-theme-preference`, `data-style`, `.sda-rise` / `.sda-grow`, `.graph__minimap`, `.graph__pulse`, `graph__card--sheet`, `appScrollSpy`, `timeline__badge` / `logoUrl`, `radar__tip`, `IMAGE_LOADER`, `content-visibility`, `.case-metrics`, `.skill-matrix`, `app-appearance-panel`.
9. Profile CMS: `ProfilePayload` includes `avatarUrl` / `resumeUrl` / `availability` / `yearsExperience` / `languages` / certifications `{title,evidenceUrl}` / education optional `evidenceUrl` / optional `i18n` (incl. `th.languages` proficiency overlay). Public proof files may live under `apps/web/public/assets/credentials/` (avoid publishing full transcripts with national ID / DOB). Admin profile save must invalidate semantic cache. Experience `logoUrl` is payload-only (no DDL); Admin experience rows upload it via media. Public `/profile` matrix is Frontend · Backend · AI/Data · DevOps · Security · Leadership; Integrations skills fold into Backend.
10. Graph workspace: ECharts **2D** only (UMD loader); `GraphNode.slug` for Project → `/work/{slug}`; mobile Core density + Graph/List; keep skill `graph-workspace` + ADR-010 current; never document sigma/echarts-gl as current unless reintroduced.
11. Case study / Admin: `businessImpact` one-liner is required for HR-facing copy (seed + Admin project edit); metric cards use top 3 `quantifiedResults` above the gallery.
12. Appearance / resume: public shell `app-appearance-panel` — lighting System/Light/Dark + styles `modern`|`simple`|`luxe` (`ai-portfolio-style` / `data-style`) + optional accent (`ai-portfolio-accent` → derived `--accent*`); high contrast clears custom accent. `resume.html` reads the same keys; print stays ATS text-based. Admin chrome stays on default JARVIS tokens (no CMS color picker) but shares surfaces/radius; Hub Content vs Ops; project edit TOC + sticky save.
13. Embeddings / indexes: document `gemini-embedding-001` (not retired `text-embedding-004`); `verify_vector_index` checks dims + ONLINE; ADR-008 stays Neo4j vectors (no pgvector for this monorepo’s GraphRAG).
14. Parse + drift-check:

```bash
python -c "import yaml; yaml.safe_load(open('contracts/openapi.yaml', encoding='utf-8')); print('ok')"
python scripts/verify_contract.py
python scripts/verify_schema.py   # if models / schema_patches changed
python scripts/verify_vector_index.py   # if embedding / index behavior changed
```

15. Commit docs/contract with the feature (or docs-only) when the user asks; push only when asked.

## Do not claim

- Fine-tuning / training cluster (feedback = soft-reweight).
- Bilingual CMS DB fields as required SoT (ADR-013 is chrome + chat; optional `projects.i18n.th` / `profile.i18n.th` overlays are lite).
- Kafka / pgvector / Genkit as production defaults unless actually enabled.
- Alembic-only schema evolution (repo is dual-run: Alembic + `schema_patches` until cutover).
