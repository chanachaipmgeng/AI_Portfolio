---
name: polish-chat-ux
description: >-
  Extend AI_Portfolio GraphRAG chat UX and API (SSE history/suggestions, markdown
  bubbles, Stop streaming, citations, STT vs chat rate limits). Use when changing
  chat-panel / ask-dock, voice-capture / speak-controller, stream.py, chat.py,
  semantic cache, or chat OpenAPI fields.
---

# Polish GraphRAG chat UX

## When to use

Chat Ask dock, SSE contract, retrieval embeddings for queries, or follow-up chips.

## Checklist

1. **Contract** — `ChatRequest` may include `history` (≤6 `{role,text}`); schemas live in `schemas/chat.py`. SSE emits `suggestions` after `done`, including cache hits (fallback chips from sources, no extra model call). `meta.promptVersion` comes from `services/rag/prompts.py`. Update `contracts/openapi.yaml` + `docs/system/api.md` + `docs/system/frontend.md`.
2. **Cache / stream** — Orchestration is `services/chat/stream.iter_chat_events` (route only rate-limits + wraps SSE). Skip semantic cache when `history` is non-empty (no `looking_cache` status; go to `retrieving`, then `rewrite_question` on the lite cascade with a 2.5s timeout). After retrieval emit `status: generating` (UI: `chat.writing`). Every `generationConfig` comes from `gemini_models.generation_config()` (minimal thinking, −2.3 s TTFB); the stream skips a model with no first byte in 10 s and cascades on 429 without sleeping. Exact hits use `semcache:chat:index` and skip embed. Identical in-flight misses share `begin_singleflight` (followers replay; they do not call Gemini). Invalidate on successful project sync **and** Admin profile save (list + hash). Store fallback must use `RETRIEVAL_QUERY`. Log `semcache_hit` / `semcache_miss` and `chat_timings`. SSE `done` includes `embedMs` / `retrieveMs` / `generateMs`. A thumb-down schedules `debounced_apply` (4s); Admin Apply stays immediate. `RAG_RERANK=1` reranks the top 8 (2s); default off.
3. **Embeddings** — Ask embeds **once** with `embed_text(..., task_type="RETRIEVAL_QUERY")` and reuses `query_vec` for lookup + dense + store. Document sync stays `RETRIEVAL_DOCUMENT`. Google provider must not silent-fallback to local 64-d.
4. **Grounding** — Project `contextText` is densified (Browse / Six-Beat / Evidence+Gallery / Skills / `Grounding: v2`). Keep `grounding_text.py` + sync packing aligned when changing retrieve quality.
5. **Frontend** — Thread state is `core/chat-session.service.ts` (`messages`, `question`, `ask()`, Stop, feedback, Export, `dockOpen`, `pageContext`; history via `core/chat-history.ts`). UI facade is `features/chat/chat-panel.component` (`variant` dock) hosted by `shared/ask-dock.component` (no `/chat` route). Mic/STT + review countdown: `voice-capture.service.ts` (panel-scoped). Speak/TTS/barge-in: `speak-controller.service.ts`. Pure silence/review/TTS-pause helpers: `voice-decision.ts`. Track messages by `id`; `AbortController` for Stop; `MarkdownPipe` / `renderSafeMarkdown(raw, sources)` for assistant HTML (`sup.cite[data-source]` from `(Project|Skill|Person|Technology|โปรเจกต์|ทักษะ):` after escape); bubble hover/focus sets `previewSourceId` (`source--active`); click focuses `#cite-chip-{id}`. Send `history` from last completed turns; handle `suggestions` as auto-Ask chips. Hero / palette / case / graph Ask opens the dock and may prefill + auto-Ask. **Export** writes `ai-portfolio-chat-{yyyymmdd}.md` and toasts `chat.exported`. Listening waveform: `AudioContext` + `AnalyserNode` on the server-STT stream (close in `stopMediaTracks`); CSS bars for Web Speech; static bars under `prefers-reduced-motion`. **Voice flow:** Silero VAD (`silero-vad.ts`, `/models/silero_vad.onnx`, load on first mic) drives silence auto-stop (~1.4 s after speech); RMS fallback if the model is missing; `MAX_RECORD_SECONDS` = 45 with a clock; STT `locale` follows the UI language switcher; transcript goes to the textarea, then a 2 s review countdown auto-sends unless typing/“Edit instead” cancels or auto-send is off; keep `lastVoiceBlob` for Retry on failure/429; `Ctrl/⌘+M` toggles the mic. **Barge-in** while Speak is open: mic listen (800 ms grace) stops TTS + SSE without auto-Ask. Never bypass GraphRAG Ask. The aura orb is `@defer`red until Speak/TTS (`when speakingId()`, prefetch on idle) and renders as a full-viewport speak stage — electric-blue raymarch (white-hot core, filament volume from a 64³ noise texture, dotted shell, HUD rings); the voice envelope (`uLevel` / `uBulge` / `uFlow`) lives in the Speak/aura path, with a Canvas 2D fallback. Keep it out of the initial bundle.
6. **Safety** — Escape HTML before markdown transforms; SSE errors stay generic client-facing copy.
7. **Limits** — Chat, STT, and TTS use separate Redis buckets (`allow_chat_request` / `allow_stt_request` / `allow_tts_request`). TTS speaks text GraphRAG already wrote (`POST /chat/tts`, 12 s per model); it is not an answer path. Optional body `provider` (`gemini`|`elevenlabs`) sticks a Speak turn after the first successful `X-TTS-Provider` (serialize the first fetch so parallel chunks do not race). Client speech: `speech-text.ts` (`speakableText` + `speechChunks` ≤160 chars) → SpeakController `enqueueSpeech` (prefetch, ≤2 in flight, 12 s abort, 60 s pause after 429/503); browser fallback pins one OS `speechSynthesis` voice per locale. A model that 429s / 5xxs / stalls sits out via `gemini_models.mark_unavailable` (in-process cooldown; `conftest.py` resets it).
8. **Verify** — `python scripts/verify_chat.py` (status/meta/`promptVersion`/token/done/`suggestions` + Thai locale + history skips cache + 429). `cd apps/api && python -m pytest` for hybrid, cache, generator, prompts, rate limit, **`test_chat_stream`**. Frontend: `voice-decision.spec.ts`, `chat-history.spec.ts`, `speech-text.spec.ts`. Golden set (not in `verify_all`, spends the chat bucket): `python scripts/eval_chat.py`. Keep follow-up Gemini calls short (`asyncio.wait_for` ~3.5s) so rate probes still fit a 60s window. After OpenAPI edits also run `python scripts/verify_contract.py`.

## Do not

- Audio → answer that skips GraphRAG
- Fine-tune / train from thumbs (soft-reweight only)
- Duplicate Gemini model fallback lists (use `gemini_models.gemini_model_cascade`)
- Migrate dense retrieve to pgvector unless explicitly requested
