---
name: sync-docs-openapi
description: Sync OpenAPI and docs after API or public UI changes in AI_Portfolio. Use when endpoints, ChatRequest fields, media limits, or public chrome behavior change, or when the user asks to update contracts/docs.
---

# Sync docs + OpenAPI

## Checklist

1. Diff code vs `contracts/openapi.yaml` (paths + schemas).
2. Update narrative: `docs/api.md`, and `docs/frontend.md` if UI-facing.
3. Data shape changes → `docs/data-model.md`; ADRs → `docs/architecture.md`.
4. New shipped wave → `docs/roadmap.md` + `docs/blueprint-alignment.md` polish list.
5. New e2e assertion → `docs/testing.md` checklist.
6. Chat-specific: keep SSE event types (`status` / `meta` / `token` / `done` / `suggestions` / `error`), optional `history`, STT schemas (`provider`: `gemini`|`whisper`|`none`), and separate chat vs STT rate limits aligned; mention markdown bubbles, Stop, follow-ups, and Voice auto-Ask in frontend.md.
7. Parse OpenAPI:

```bash
python -c "import yaml; yaml.safe_load(open('contracts/openapi.yaml', encoding='utf-8')); print('ok')"
```

8. Commit docs/contract with the feature (or docs-only) when the user asks; push only when asked.

## Do not claim

- Fine-tuning / training cluster (feedback = soft-reweight).
- Bilingual CMS DB fields (ADR-013 is chrome + chat only).
- Kafka / pgvector / Genkit unless actually shipped.
