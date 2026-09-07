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
2. **Cache** — Skip semantic cache when `history` is non-empty; invalidate cache on successful project sync.
3. **Embeddings** — Questions use `embed_text(..., task_type="RETRIEVAL_QUERY")`; document sync stays `RETRIEVAL_DOCUMENT`.
4. **Frontend** — Track messages by `id`; `AbortController` for Stop; `MarkdownPipe` for assistant HTML; send `history` from last completed turns; handle `suggestions` as auto-Ask chips; highlight cited source chips.
5. **Safety** — Escape HTML before markdown transforms; SSE errors stay generic client-facing copy.
6. **Limits** — Chat and STT use separate Redis buckets (`allow_chat_request` / `allow_stt_request`).
7. **Verify** — `python scripts/verify_chat.py` (status/meta/token/done + 429). Keep follow-up Gemini calls short (`asyncio.wait_for` ~3.5s) so rate probes still fit a 60s window. After OpenAPI edits also run `python scripts/verify_contract.py`.

## Do not

- Audio → answer that skips GraphRAG
- Fine-tune / train from thumbs (soft-reweight only)
- Duplicate Gemini model fallback lists (use `gemini_models.gemini_model_cascade`)
