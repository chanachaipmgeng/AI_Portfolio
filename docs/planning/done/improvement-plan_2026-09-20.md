# Improvement plan — chat API and edge vision

Sprint plan after UX Waves 1–3. **Sprints 0–6 are done** (aura orb, Gemini TTS, Silero VAD + barge-in, MediaPipe Hands on `/vision`). This file is the **closed** sprint track — further backlog (Prometheus, Redis threads, Hands→chat/graph) stays ask-first.

Order alternates chat and vision: correctness first, then flexibility, then performance and observability. Sprint 6 is a visual/voice layer that only starts once the chat pipeline is measured (Sprint 5).

```mermaid
flowchart LR
  S0[Sprint0_Docs] --> S1[Sprint1_ChatCorrectness]
  S1 --> UX[ChatUX_AskDock_Voice]
  UX --> S2[Sprint2_VisionCorrectness]
  S2 --> S3[Sprint3_ChatQuality]
  S3 --> S4[Sprint4_VisionFlex]
  S4 --> S5[Sprint5_PerfObservability]
  S5 --> S6[Sprint6_VoicePersona]
```

## Intentional skips

Do not add these unless the user asks: pgvector, Kafka/Debezium, model fine-tuning, Genkit-as-RAG-core, sigma.js, echarts-gl, S3, bilingual CMS schema, GitLab CI, Alembic.

## Gap inventory — chat / GraphRAG

| Pri | Gap | Evidence |
|---|---|---|
| P0 | Graph-channel ids are `project:{uuid}` while dense uses Neo4j `node.id`, so feedback penalties can miss | Closed in Sprint 1 — `canonical_source_id` |
| P0 | Cache hit returns before `suggestions` | Closed in Sprint 1 — fallback chips after `done` |
| P0 | 429 copy hard-codes “max 5” | Closed in Sprint 1 — `chat_rate_limit_detail` |
| P0 | No unit tests for hybrid, cache, generator, rate limit | Closed in Sprint 1 — `apps/api/tests/` |
| P1 | Prompts live inline; no version in SSE `meta` | Closed in Sprint 3 — `prompts.py` `PROMPT_VERSION=v1` on `meta` |
| P1 | No query rewrite when `history` is set; no rerank | Closed in Sprint 3 — rewrite 1.5s (else raw); `RAG_RERANK=1` listwise top 8, 2s |
| P1 | Thumbs do not refresh penalties until Admin Apply | Closed in Sprint 3 — debounced apply (4s); Admin Apply stays immediate |
| P1 | No golden-set eval | Closed in Sprint 3 — `docs/artifacts/eval/questions.json` + `scripts/eval_chat.py` |
| P2 | Cache stampede and O(n) cosine scan | Closed in Sprint 5 — singleflight + `semcache:chat:index` |
| P2 | Sparse channel is `CONTAINS` over labels | Closed in Sprint 5 — Neo4j full-text `portfolio_text` (+ CONTAINS fallback) |
| P2 | New `httpx` client per Gemini/embed call | Closed in Sprint 5 — `core/http_client.py` lifespan client |
| P3 | No stage timings (`embed_ms` / `retrieve_ms` / `generate_ms`) | Closed in Sprint 5 — SSE `embedMs` / `retrieveMs` / `generateMs` + `chat_timings` log |

OpenAPI narrative was aligned in Sprint 0: SSE types include `suggestions` and `error`; STT is a separate 10/min fixed window; feedback apply is documented as Redis soft-reweight (ADR-012).

## Gap inventory — computer vision

| Pri | Gap | Evidence |
|---|---|---|
| P0 | ORT session is never disposed on stop | Closed in Sprint 2 — `YoloSession.dispose`, worker `dispose` → `disposed`, `releaseEngine()` |
| P0 | “Both” overlay loads pose only | Closed in Sprint 2 — two sessions alternate per inference |
| P0 | Face inference is main-thread only | Documented + capped in Sprint 2 (`faceMinIntervalMs`); worker port stays out of scope |
| P0 | Camera errors collapse to one string | Closed in Sprint 2 — `cameraErrorKey` → `vision.cam*` |
| P0 | WebGPU miss is silent | Closed in Sprint 2 — `GpuFallback` on the Details GPU row |
| P1 | Thresholds are literals (0.35 / 0.45 / 0.55) | Closed — `vision.config.ts` plus Details sliders (Sprint 4) |
| P1 | No model picker or manifest | Closed in Sprint 4 — `/models/manifest.json` + detect picker |
| P2 | Drop-when-busy only; no FPS ladder | Closed in Sprint 4 — input ladder 640/480/384 + `inferStride` |
| P2 | No Cache Storage for models (Nginx cache only) | Closed in Sprint 4 — `ai-portfolio-vision-models` Cache Storage |
| P3 | No snapshot, video-file input, or p50/p95 panel | Closed in Sprint 4 — canvas snapshot, file input, Details p50/p95 |
| P3 | No letterbox/NMS unit tests | Closed in Sprint 2 — `yolo-core.spec.ts`, `vision.page.spec.ts` (Karma) |

Admin face login stays descriptor-only cosine vs `users.face_embedding`. No liveness. Do not claim one.

## Sprint 0 — Docs, rules, contract alignment

**Status:** Done (this change set).

- `docs/system/frontend.md`, `architecture.md` (ADR-014), `blueprint-alignment.md`, `testing.md`, `runbook.md`, `docs/README.md`
- `contracts/openapi.yaml` descriptions (SSE, STT bucket, feedback, fixed window)
- Skills: `polish-chat-ux`, `graph-workspace`, `verify-stack`, `sync-docs-openapi`, new `edge-vision`
- Rules: `project-stack`, `angular-web`, `fastapi-api`, `docs-contracts`, new `vision-edge`, `e2e-playwright`

**Exit:** `verify_contract.py` passes. Stale phrases `200px`, `+ Explore`, `Shares the chat rate limit`, and “light / dark” as the only theme are gone from docs.

## Sprint 1 — Chat API correctness

**Status:** Done.

**Goal:** one source id, suggestions on every successful answer, honest rate-limit copy, unit tests.

| Item | Target |
|---|---|
| Normalize graph and dense ids before penalties | Done — `canonical_source_id` |
| Emit `suggestions` on cache hit (fallback chips, no extra model call) | Done — `chat.py` cache return |
| 429 text from settings | Done — `chat_rate_limit_detail` |
| Tests | Done — `test_hybrid.py`, `test_semantic_cache.py`, `test_generator.py`, `test_rate_limit.py` |
| Script | Done — `scripts/verify_chat.py` |

**Exit:** `pytest` in `apps/api` green; `python scripts/verify_all.py` green.

**Verify:** `cd apps/api && python -m pytest`; `python scripts/verify_all.py`.

## Chat UX wave — Ask dock and voice (between Sprint 1 and 2)

**Status:** Done.

| Item | Target |
|---|---|
| Shared thread state | `core/chat-session.service.ts` (`messages`, `ask()`, Stop, feedback, Export, `dockOpen`, `pageContext`) |
| Reusable panel | `features/chat/chat-panel.component` (`variant` page / dock) |
| Ask dock | `shared/ask-dock.component` — desktop FAB opens a non-modal right drawer; Escape closes; focus returns; hidden ≤719px and on `/chat`, `/graph`, `/admin/**`; case study registers “Tell me about {title}” |
| Mic UX | icon-only mic, `Ctrl/⌘+M`, Silero VAD silence auto-stop (~1.4 s; RMS fallback) + 45 s cap + clock, barge-in while Speak, STT locale follows UI EN/TH, 2 s review countdown before auto-send (persisted toggle), Retry transcription from the kept blob, Transcribe → Search → Answer stepper |
| Tests / docs | `smoke.spec.ts` dock test; `docs/system/frontend.md`; rules `angular-web`, `project-stack`; skill `polish-chat-ux` |

## Sprint 2 — Vision correctness

**Status:** Done.

**Goal:** stop leaks memory, overlay labels match behavior, errors and GPU fallback are readable.

| Item | Target |
|---|---|
| `YoloSession.dispose()` + worker `dispose`, called from `stop()` | Done — `releaseEngine()` awaits `disposed` (≤ `disposeTimeoutMs`) before `terminate`; main sessions released too |
| “Both” = detect + pose on alternate frames | Done — worker/main hold one session per task; `pickTask()` alternates; `onInferResult(task, …)` refreshes per layer |
| Face cadence: document main-thread limit and cap the tick rate | Done — `faceMinIntervalMs` 150 + `vision.faceHint` copy |
| Typed camera errors → `vision.*` keys | Done — `cameraErrorKey` + `camDenied` / `camNotFound` / `camBusy` / `camInsecure` / `camGeneric`; `modelLoadFailed`, `inferFailed` |
| WebGPU-unavailable line in Details | Done — `GpuFallback` → **GPU** row |
| Reduced motion pauses the sparkline | Done — `pushFpsSample` skips redraw under `prefers-reduced-motion` |
| Unit tests for letterbox, NMS, pose parse | Done — Karma (not Vitest): `yolo-core.spec.ts`, `vision.page.spec.ts` |
| Thresholds in one place (pulled forward from Sprint 4) | Done — `vision.config.ts` |
| Found while verifying: `/ort/*.mjs` served as `application/octet-stream`, so `import()` of the ORT glue failed on Compose and no YOLO session could load | Fixed — `types { application/javascript mjs; }` in `infra/nginx/web.conf`, `m?js` in both long-cache locations, `verify_hardening.py` asserts the MIME type. Returning visitors may hold the old immutable response for up to 7 days (it was already broken for them). |

**Exit:** Karma 14/14 green; `vision-isolation.spec.ts` passes; on Compose, Both mode ran over SAB with the GPU row reading a fallback reason, and 5 Stop → Start cycles completed with `disposed` acknowledged in ~110 ms each and no error.

**Verify:** `cd apps/web && npx ng test --watch=false --browsers=ChromeHeadless`; `cd e2e && npx playwright test tests/vision-isolation.spec.ts`; `python scripts/verify_hardening.py`.

## Sprint 3 — Chat quality and flexibility

**Status:** Done.

**Goal:** prompts are versioned; optional rewrite and rerank; feedback can refresh itself; a golden set exists.

| Item | Target |
|---|---|
| Prompt registry + `PROMPT_VERSION` on SSE `meta` | Done — `services/rag/prompts.py` (`v1`); OpenAPI + `docs/system/api.md` |
| Query rewrite when `history` is non-empty (Gemini, 1.5s timeout, else raw question) | Done — `rewrite_question`; retrieval only, answer still sees the original turn |
| Listwise rerank of top 8, off unless `RAG_RERANK=1`, 2s timeout | Done — `rerank_hits` / `apply_rerank_order` |
| Debounced `BackgroundTasks` apply after a thumb-down; keep Admin Apply | Done — `try_acquire_apply_slot` + `debounced_apply` (4s); admin route unchanged |
| Golden set | Done — `docs/artifacts/eval/questions.json` + `scripts/eval_chat.py` |

**Eval baseline** (Compose `localhost:18080`, 2026-09-19, `RAG_RERANK` off): retrieval **3/3**, citation **3/3**, Thai script **1/1**.

**Exit:** baseline written above; `meta.promptVersion` in OpenAPI.

**Verify:** `docker compose exec -T api python -m pytest`; `python scripts/verify_chat.py`; `python scripts/eval_chat.py` (not in `verify_all`).

## Sprint 4 — Vision flexibility and performance

**Status:** Done (2026-09-19).

**Goal:** thresholds and models are selectable; repeat visits do not re-download weights.

Shipped ONNX graphs take a fixed 640×640 input. The ladder still letterboxes at 640 / 480 / 384, then nearest-resamples back to 640 and scales the letterbox meta so boxes stay in the source frame. The FPS lever is `inferStride` (every frame / every 2nd / every 3rd) when the rung steps down after three UI-FPS samples below 12 (or back up above 24).

| Item | Target |
|---|---|
| Details sliders and `?score=` on top of `vision.config.ts` | Done — score 0.05–0.9 and IoU 0.1–0.9; `tune` message, no session reload |
| `/models/manifest.json` (n, n-pose, byte sizes) + picker | Done — `scripts/fetch-yolo-model.js` rewrites the manifest; detect entries in the page |
| Cache Storage for `.onnx` / `.wasm` with a progress line | Done — `ai-portfolio-vision-models`; a hit reports progress 1 immediately |
| Input size ladder 640 / 480 / 384 when UI FPS drops | Done — resample + stride (model matmul stays 640) |
| Snapshot PNG; optional video-file input | Done — canvas download; file input skips `getUserMedia` |
| One-line privacy note before the first `getUserMedia` | Done — `vision.privacy` (EN/TH) |
| p50/p95 infer in Details | Done — last 40 samples |

**Exit:** first Start shows progress; second Start in the same browser skips the download; changing the score slider changes boxes without a reload.

## Sprint 5 — Performance, resilience, observability

**Status:** Done (2026-09-19). Prometheus `/metrics` and server-side chat threads in Redis were not shipped (new dependency / new persistence — ask first).

**Goal:** measure retrieve vs generate, and stop stampedes.

| Item | Target |
|---|---|
| Singleflight lock + hash index for semantic cache | Done — `exact_cache_key` / `semcache:chat:index`; `begin_singleflight` so identical in-flight Asks share one leader |
| Neo4j full-text index for the sparse channel | Done — `portfolio_text`; CONTAINS fallback; no PyThaiNLP |
| Dense ANN Project and Skill in parallel | Done — `asyncio.gather` on the two vector indexes |
| One `httpx.AsyncClient` for app lifespan | Done — `core/http_client.py` (embeddings, generator, Gemini, STT) |
| `embed_ms` / `retrieve_ms` / `generate_ms` in logs and SSE `done` | Done — log `chat_timings`; SSE `embedMs` / `retrieveMs` / `generateMs` |

**Exit:** timings visible on one Ask; cache concurrent misses do not all call Gemini.

## Sprint 6 — Voice persona (“hologram” orb) for chat

**Status:** Done (Phases A–D, 2026-09-20).

**Goal:** a JARVIS-style audio-reactive orb in `chat-panel` that reflects the existing Idle / Listening / Thinking / Speaking states, with real AI speech and low perceived latency — **without** replacing GraphRAG Ask.

**Decisions already made (keep unless the user reopens them):**

- The brain stays the modular pipeline STT → GraphRAG Ask (SSE) → TTS. **Do not** use Gemini Live / OpenAI Realtime audio-in→audio-out as the answer path: it skips retrieval, citations, semantic cache, feedback reweight, and the chat rate bucket (violates the “no audio→answer that skips retrieval” constraint). Perceived latency comes from sentence-chunked TTS while tokens stream, not from a realtime API.
- State machine already exists as signals in `chat-panel.component`: `micState`, `voiceStep` (1 transcribe · 2 search · 3 answer), `streaming`, `speakingId`. The orb only subscribes; no backend change in Phase A.
- Rendering is **WebGL2 raymarch** in `aura-orb.component.ts` (filaments from two noise iso-surfaces, noise baked in a tileable 64³ texture, dotted shell, HUD rings, white-hot core). Voice level goes through an attack/release envelope inside the component (`uLevel` / `uBulge` / `uFlow`), not a CSS scale. Canvas 2D fallback draws strands, dashed rings, core, and sparks. Speak opens a full-viewport stage (`chat-panel` `.speak-stage`, HUD rings, Stop / Escape). Three.js only if explicitly requested, and then only `@defer`red — never in the initial bundle.
- No GSAP / Anime.js — colour and shape transitions are lerps in the render loop driven by state.
- Hand gestures (MediaPipe Hands) are **not** part of chat. Phase D is a Hands overlay on `/vision` only (self-hosted wasm under COEP `credentialless`; pinch / open-palm drive an in-page preview orb — not Speak stage or `/graph`).
- Decorative: `aria-hidden`, text statuses stay; static orb under `prefers-reduced-motion` and high contrast; pause rAF while the tab is hidden.

| Phase | Item | Status |
|---|---|---|
| A | Aura orb: WebGL2 filament volume (`@defer` until Speak), electric blue / ice, audio envelope, speak-stage HUD, Canvas 2D fallback, static under reduced motion / high contrast | Done — `aura-orb.component.ts` |
| B | Server TTS + talk-while-streaming | Done — Gemini TTS (`gemini-3.1-flash-tts-preview`, voice `Kore`; `gemini-2.5-flash-preview-tts` is out of the default cascade) on the existing `GOOGLE_API_KEY`. Not ElevenLabs. `POST /chat/tts`, Redis `tts:v1:`, `allow_tts_request` (12/min), Nginx `tts_limit`. `speechSynthesis` fallback. |
| C | Silero VAD on the existing `onnxruntime-web` (self-hosted `/models/silero_vad.onnx`, loaded on first mic use) replaces RMS thresholds; barge-in (speech during Speaking stops TTS and the stream); RMS fallback if the model fails to load | Done — `silero-vad.ts` + `chat-panel.component.ts`; fetch via `scripts/fetch-silero-vad.js` / Docker build |
| D | MediaPipe Hands overlay on `/vision` — HandLandmarker landmarks + pinch/open-palm drive an in-page preview orb (not chat Speak or `/graph`) | Done — `hands-session.ts` / `hands-gestures.ts`; wasm `/mediapipe/`, model `/models/hand_landmarker.task` |

**TTS:** Gemini on the existing `GOOGLE_API_KEY` (`GEMINI_TTS_MODEL=gemini-3.1-flash-tts-preview`, voice `Kore`). ElevenLabs was not added. Thai quality is whatever that voice returns; the browser voice remains the fallback.

**Exit:** orb changes Idle → Listening → Thinking → Speaking. Server WAV for “GraphRAG keeps the answer grounded.” returned in **14.6 s** (`verify_chat`, 2026-09-19, 136890 bytes). That misses the 1.5 s first-word target: this Gemini TTS model returns the whole clip, not a stream. Sentence chunking still starts that clip before later sentences finish. Phase C: silence auto-stop and barge-in use Silero when available (grace 800 ms + consecutive frames to limit speaker echo). Phase D: Hands pill on `/vision` draws a 21-point skeleton and updates the preview orb from pinch / drag / open-palm. Prometheus `/metrics` and Redis chat threads remain Sprint 5 ask-first (out of scope).

## Recommended rules (shipped in Sprint 0)

- `.cursor/rules/vision-edge.mdc` — dispose sessions, surface WebGPU fallback, no model binaries in git, keep COOP/COEP.
- `.cursor/rules/e2e-playwright.mdc` — locale init, `toBeHidden()`, scroll before `@defer`, PowerShell env, known admin strict-mode failure.

## How to update this file

When a sprint item ships, change its row and the sprint status. Do not delete the gap tables; mark the row done. Follow `.cursor/rules/docs-contracts.mdc`.
