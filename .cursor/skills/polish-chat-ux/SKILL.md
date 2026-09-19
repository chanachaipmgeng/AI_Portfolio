---
name: polish-chat-ux
description: >-
  Extend AI_Portfolio GraphRAG chat UX and API (SSE history/suggestions, markdown
  bubbles, Stop streaming, citations, STT vs chat rate limits). Use when changing
  chat.page, generator.py, chat.py, semantic cache, or chat OpenAPI fields.
---

# Polish GraphRAG chat UX

## When to use

Chat page, SSE contract, retrieval embeddings for queries, or follow-up chips.

## Checklist

1. **Contract** — `ChatRequest` may include `history` (≤6 `{role,text}`); SSE may emit `suggestions` after `done`. Update `contracts/openapi.yaml` + `docs/api.md` + `docs/frontend.md`.
2. **Cache** — Skip semantic cache when `history` is non-empty (no `looking_cache` status; go to `retrieving`). Invalidate on successful project sync **and** Admin profile save. Store fallback must use `RETRIEVAL_QUERY`. Log `semcache_hit` / `semcache_miss` with score/locale/provider.
3. **Embeddings** — Ask embeds **once** with `embed_text(..., task_type="RETRIEVAL_QUERY")` and reuses `query_vec` for lookup + dense + store. Document sync stays `RETRIEVAL_DOCUMENT`. Google provider must not silent-fallback to local 64-d.
4. **Grounding** — Project `contextText` is densified (Browse / Six-Beat / Evidence+Gallery / Skills / `Grounding: v2`). Keep `grounding_text.py` + sync packing aligned when changing retrieve quality.
5. **Frontend** — Track messages by `id`; `AbortController` for Stop; `MarkdownPipe` for assistant HTML; send `history` from last completed turns; handle `suggestions` as auto-Ask chips; highlight cited source chips.
6. **Safety** — Escape HTML before markdown transforms; SSE errors stay generic client-facing copy.
7. **Limits** — Chat and STT use separate Redis buckets (`allow_chat_request` / `allow_stt_request`).
8. **Verify** — `python scripts/verify_chat.py` (status/meta/token/done + 429). Keep follow-up Gemini calls short (`asyncio.wait_for` ~3.5s) so rate probes still fit a 60s window. After OpenAPI edits also run `python scripts/verify_contract.py`.

## Do not

- Audio → answer that skips GraphRAG
- Fine-tune / train from thumbs (soft-reweight only)
- Duplicate Gemini model fallback lists (use `gemini_models.gemini_model_cascade`)
- Migrate dense retrieve to pgvector unless explicitly requested
