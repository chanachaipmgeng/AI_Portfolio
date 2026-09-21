# Genkit RAG bridge (Epic 6)

**Status:** Shipped (stub) — flag delegates to raw GraphRAG stream  
**Updated:** 2026-09-22

## Shipped

- `GENERATOR_BACKEND=raw|genkit` (default `raw`)
- `apps/api/app/services/rag/genkit_bridge.py` logs and delegates to `stream_answer`
- Parity unit test: genkit flag still emits `token` / `done` via raw path

## Open (ask-first — do not enable as RAG core without request)

- Node Genkit flows / eval hooks without replacing GraphRAG retrieve
- Side-by-side latency/quality eval harness vs raw Gemini
