# Genkit RAG bridge (Epic 6)

**Status:** Partial — Python stub only  
**Updated:** 2026-09-22

## Shipped

- `GENERATOR_BACKEND=raw|genkit` (default `raw`)
- `apps/api/app/services/rag/genkit_bridge.py` logs and delegates to `stream_answer`

## Open

- Node Genkit flows / eval hooks without replacing GraphRAG retrieve
- Feature parity tests vs raw Gemini path
