# AI_Portfolio — System Architecture

**Status:** Phases 1–8 implemented (see [roadmap.md](../planning/done/roadmap_2026-09-20.md)).  
Reference blueprint: [Full System Architecture Blueprint](https://docs.google.com/document/d/12p8x1f-M_MW1JYF2Y2xIJlv0Fjjmnlwi/edit)

Docs index: [README.md](../README.md)

## Vision

Enterprise-grade interactive portfolio that serves three goals:

1. Lead/Architect screening (human + AI parsers)
2. Demonstration of advanced AI engineering (GraphRAG, client-side computer vision)
3. Cost-effective, secure, maintainable backend architecture

## Architecture principles

| Principle | Decision |
|---|---|
| Source of truth | PostgreSQL (ACID) |
| Derived graph | Neo4j, synced eventually via FastAPI `BackgroundTasks` |
| Cache / rate limit | Redis (semantic cache list + fixed-window chat and STT limits) |
| Media files | Docker volume `media_data` (no S3); Nginx serves `/media/` |
| Profile CMS | Singleton `profile_settings` row; public `GET /profile` |
| Embeddings | `auto`: Google `gemini-embedding-001` (768-d via `outputDimensionality`) when `GOOGLE_API_KEY` set, else local hashing (64-d) |
| Browser ↔ Neo4j | Never direct; all graph access via FastAPI |
| Admin surface | Same Angular SPA under `/admin` (JWT); hub + projects/skills/media/profile |
| Edge ML | YOLOv8 ONNX + face-api + MediaPipe Hands in-browser; frames never leave the device |
| Graph communities | Leiden (`leidenCommunity`); Louvain fallback only if packages missing |

## High-level topology

```mermaid
flowchart LR
  browser[Browser]
  nginx[Nginx]
  web[AngularSPA]
  api[FastAPI]
  pg[(PostgreSQL)]
  neo[(Neo4j)]
  redis[(Redis)]
  vol[media_data]
  gemini[Gemini optional]

  browser --> nginx
  nginx --> web
  nginx -->|/api| api
  nginx -->|/media| vol
  api --> pg
  api --> neo
  api --> redis
  api -->|write files| vol
  api -.->|if GOOGLE_API_KEY| gemini
  web -.->|ONNX WebGPU / WASM Worker| browser
```

## Five pillars

| Pillar | Tech | Role |
|---|---|---|
| AI-Optimized Frontend | Angular 19 Zoneless, Signals, Tailwind, JSON-LD | Six-Beat case studies; scraper-friendly markup |
| GraphRAG Chatbot | FastAPI, hybrid retrieval, optional Gemini, Redis | WRRF fusion + early SSE `status` + semantic cache; Gemini STT → Ask |
| Knowledge Graph Workspace | ECharts 2D graph | Pre-computed metrics + layout; interactive 2D render only |
| Edge Computer Vision | YOLOv8 ONNX, face-api, MediaPipe Hands, WebGPU / WASM SIMD, Web Worker | On-device detect / pose / face / hands; adaptive frame dropping |
| Admin CMS & Persistence | PostgreSQL, Neo4j, BackgroundTasks, `media_data` volume | Polyglot write path + image library + profile CMS |

## Monorepo layout

```
AI_Portfolio/
  apps/
    web/                          # Angular 19 zoneless + Tailwind
      src/app/
        core/                     # auth, HTTP, SEO/JSON-LD
        features/
          home/
          case-studies/
          graph-workspace/
          chat/                   # chat-panel + voice-capture + speak-controller
          vision/                 # YOLO worker + face + MediaPipe Hands
          admin/                  # hub, projects, skills, media, profile
      public/
        models/                   # yolov8n*.onnx, face-api, silero_vad, hand_landmarker.task (fetched; not in git)
        ort/                      # ORT WASM (synced from node_modules)
        mediapipe/                # Tasks Vision wasm (synced; not in git)
    api/                          # FastAPI
      app/
        main.py                   # lifespan, middleware, exception handlers
        api/v1/                   # health, projects, profile, graph, chat, admin/
                                  # admin/ = auth · projects · skills · media · profile
        core/                     # settings (incl. MEDIA_*), security, redis, …
        schemas/                  # incl. chat.py (request/STT/TTS/feedback)
        services/
          chat/                   # stream.iter_chat_events, threads
          cms/                    # project_write (Admin apply)
          media/                  # disk store + MIME sniff
          rag/                    # hybrid retrieve + generator
          graph/                  # workspace + metrics/sync writes
          sync/                   # BackgroundTasks project sync
          embeddings/             # local hashing embeddings
        persistence/
          postgres/               # models, seed.py, seed_catalog/
          neo4j/
  contracts/openapi.yaml
  infra/
    nginx/
      nginx.conf                  # edge: headers, limits, cache, SSE, /media/
      web.conf                    # static SPA container
      security-headers.conf
    docker/
      Dockerfile.api
      Dockerfile.web
  scripts/                        # verify_*, fetch-yolo, sync-ort
  docs/                           # system/ · ops/ · planning/{done,open}/ · artifacts/
  docker-compose.yml
  docker-compose.prod.yml
  .env.example
```

## Frontend routes

See [frontend.md](./frontend.md) for detail.

| Route | Responsibility |
|---|---|
| `/` | Brand hero + featured work (profile API + cover images) |
| `/work` | Filterable work index |
| `/work/:slug` | Six-Beat case study |
| `/profile` | Person page (sub-nav, radar, timeline) |
| `/graph` | Knowledge graph workspace |
| Ask dock | GraphRAG SSE client (`features/chat` + shell FAB / tab — no `/chat` route) |
| `/vision` | On-device YOLO + face enroll/match + Hands |
| `/admin` | CMS hub |
| `/admin/projects/**` | Project CRUD + cover/evidence upload |
| `/admin/skills` | Skills CRUD |
| `/admin/media` | Media library |
| `/admin/profile` | Profile CMS |
| `/media/*` | Uploaded images (Nginx → volume) |

## Backend API surface

Routers under `apps/api/app/api/v1/` — full table in [api.md](./api.md).

### RAG pipeline (implemented)

1. Dense retrieval — Neo4j `db.index.vector.queryNodes` over `project_embedding` / `skill_embedding` (scan+cosine fallback)
2. Sparse retrieval — Cypher keyword matching over Project Six-Beat props + Person profile text
3. Graph traversal — multi-hop along skill/project/tech edges
4. Weighted Reciprocal Rank Fusion (WRRF), fused top-k **8**; Person profile hit prepended when present
5. Answer stream — Gemini (`maxOutputTokens` 900, finished conversational turn) when `GOOGLE_API_KEY` is set; otherwise a short grounded fallback SSE

Project retrieve text joins Six-Beat fields via packed `contextText` (not summary-only coalesce). See [data-model.md](./data-model.md).

### Sync pipeline

1. Admin write → PostgreSQL; `neo4j_sync_status = PENDING`
2. `BackgroundTasks`: embeddings (Google or local), Neo4j upsert (Six-Beat + quantified + Person from profile), degree centrality + **Leiden** + force-directed `layoutX`/`layoutY`
3. Status → `SYNCED` or `FAILED` (+ `sync_error` / `sync_logs`); Admin Retry

API startup re-syncs **PENDING/FAILED** projects then `recompute_graph_metrics()` (avoids re-embedding every publish on restart). Admin `PUT /admin/profile` upserts the Person node without requiring a project write. Grounding field upgrades: mark projects PENDING or use Admin Retry.

### Media pipeline

1. Admin `POST /admin/media` (multipart, JWT) → MIME sniff + size cap → UUID filename under `MEDIA_ROOT`
2. Row in `media_assets`; public URL `/media/{stored}`
3. Nginx serves volume; evidence/cover may reference that path or external URLs
4. Delete refuses with **409** when URL is still used as project cover or artifact evidence

### Cost & safety controls

- Redis fixed window: **5 / min / IP** on chat, **10 / min / IP** on STT (`STT_RATE_LIMIT_PER_MINUTE`), plus Nginx zones
- Semantic cache: cosine ≥ **0.92** over last 100 entries (24h TTL)
- Nginx: chat / auth / api rate zones, connection limit, COOP/COEP + security headers, `client_max_body_size 22m`  
  Details: [security.md](./security.md), [runbook.md](../ops/runbook.md)

## Deployment

| Component | Configuration |
|---|---|
| Nginx | Headers, gzip, SSE no-buffer, immutable static cache, multi-zone `limit_req`, `/media/` |
| Docker networks | `edge` (nginx/web/api); `data` internal (postgres/redis/neo4j + api) |
| Volumes | `postgres_data`, `neo4j_data`, `media_data` (api + nginx) |
| Compose | `docker-compose.yml` + optional `docker-compose.prod.yml` |
| Verify | `scripts/verify_hardening.py`, `verify_chat.py`, `verify_redis_limit.py`, `verify_vector_index.py` |

Default local site: `http://localhost:18080` (`NGINX_PORT`).

---

## Architecture Decision Records (ADR)

### ADR-001: Monorepo with two apps

- **Status:** Accepted
- **Decision:** Single repo with `apps/web` + `apps/api`; OpenAPI in `contracts/`.

### ADR-002: PostgreSQL as source of truth

- **Status:** Accepted
- **Decision:** Authoritative writes to PostgreSQL; Neo4j is derived/async.

### ADR-003: Lean BackgroundTasks instead of Kafka/CDC

- **Status:** Accepted (**dual-run:** optional Kafka publish)
- **Context:** Enterprise blueprints often prescribe Transactional Outbox + Debezium/Kafka for PG→graph sync. At personal-portfolio scale that stack adds ops cost without proportional interview value.
- **Decision:** In-process FastAPI `BackgroundTasks` after PostgreSQL commit; `neo4j_sync_status` (`PENDING` / `SYNCED` / `FAILED`) + Admin Retry + `sync_logs`. This is a **lean eventual-consistency path** — same consistency story as a minimal outbox (domain write succeeds first; Neo4j catches up asynchronously) without a broker or CDC connector.
- **Dual-run (2026-09-22):** When `KAFKA_ENABLED=1`, lifespan starts a long-lived producer + audit consumer; sync emits `project.upserted` / `project.deleted` (`docker compose --profile kafka`). Default demo stays BackgroundTasks-only. Playbook: [pgvector-kafka-dual-run.md](../ops/pgvector-kafka-dual-run.md).
- **Consequences:** Sync can lag or fail until Retry; no cross-instance job queue unless Kafka profile is enabled.
### ADR-004: Admin inside the public SPA

- **Status:** Accepted (updated)
- **Decision:** `/admin/**` in the same Angular app with JWT. Public header / footer / Ask FAB are **hidden** on `/admin/**`; CMS chrome is the nested `admin-shell` only (login keeps a “View site” escape hatch).

### ADR-005: Browser never talks to Neo4j

- **Status:** Accepted
- **Decision:** Graph UI uses only `GET /api/v1/graph/workspace`.

### ADR-006: Zoneless Angular + Signals

- **Status:** Accepted
- **Decision:** Zoneless CD for INP; Signals as primary state.

### ADR-007: Edge vision stays on-device

- **Status:** Accepted (updated)
- **Decision:** YOLOv8 ONNX in Worker; detect + pose (`yolov8n-pose`) overlays; WebGPU → WASM; adaptive frame drop; COOP/COEP required. When `crossOriginIsolated`, prefer SharedArrayBuffer frame ring to the Proxy Worker (ImageBitmap fallback). **Face** uses face-api.js (TinyFaceDetector + FaceRecognitionNet) on-device with an IndexedDB gallery — frames are never uploaded. **Hands** uses MediaPipe GestureRecognizer (default) or HandLandmarker (self-hosted wasm under `/mediapipe`, models `/models/gesture_recognizer.task` / `hand_landmarker.task`) on the main thread; pinch / open-palm drive an in-page preview orb and, when `gestureBridgeEnabled`, publish to Ask Speak stop + `/graph` pan/zoom. Admin Face Login is a separate path (client descriptor → API cosine vs Postgres JSONB); it is not the IVAP InsightFace+pgvector production path.

### ADR-008: Embeddings for GraphRAG

- **Status:** Accepted (updated; **dual-run:** optional pgvector)
- **Context:** Need dense retrieval and semantic cache without hard offline failures; avoid a separate vector DB in v1.
- **Decision:** `EMBEDDING_PROVIDER=auto` uses Google `gemini-embedding-001` (768-d via `outputDimensionality`) when `GOOGLE_API_KEY` is set; otherwise deterministic local hashing (64-d). Neo4j holds native **vector indexes** (`project_embedding`, `skill_embedding`) created on API startup / sync; dense retrieve uses `db.index.vector.queryNodes` with scan+cosine fallback. Nodes store `embeddingProvider` + `embeddingDim`. On startup, indexes with wrong/unparseable dimensions are dropped/recreated; projects whose Neo4j embeddings miss the active dim (or lack densified `Grounding: v2` context) are marked `PENDING` for re-embed. Google provider failures do **not** silently write local 64-d vectors into a 768-d index.
- **Dual-run (2026-09-22):** `DENSE_BACKEND=pgvector` stores 768-d vectors on sync into `projects.embedding` (HNSW) and attempts ANN first; empty column or errors **fall back to Neo4j** (default). Compose Postgres image includes pgvector; Neo4j remains the shipped ANN path. Playbook: [pgvector-kafka-dual-run.md](../ops/pgvector-kafka-dual-run.md).
- **Consequences:** Mixed-dimension vectors score 0 in cosine; semantic cache entries are tagged by provider; no dedicated vector DB product in v1 unless pgvector flag is exercised. Changing `EMBEDDING_PROVIDER` requires a restart (or Admin Retry) so pending sync can rebuild vectors.

### ADR-009: Leiden communities for graph workspace

- **Status:** Accepted
- **Context:** UI contract field is `leidenCommunity`; v1 temporarily used Louvain.
- **Decision:** Compute communities with **Leiden** (`igraph` + `leidenalg`); fall back to Louvain only if those packages are unavailable.
- **Consequences:** API image installs igraph/leidenalg (and build deps); community IDs may differ from prior Louvain runs after re-sync.

### ADR-010: Server-side graph layout

- **Status:** Accepted (updated)
- **Context:** Production blueprints ask to pre-compute ForceAtlas2 physics on the backend so the browser only renders.
- **Decision:** On sync (and API startup), NetworkX **`forceatlas2_layout`** (seed=42; optional `fa2` package fallback) writes `layoutX` / `layoutY` on Neo4j nodes (`spring_layout` / circular as last resort). `GET /graph/workspace` returns `x`/`y` (and Project `slug` when present). The Angular client renders with **ECharts 2D** `graph`: first paint is a static `layout: 'none'` of server coordinates (wide normalized span for readable labels); **Lengthen edges** is a user-triggered short force burst; Project nodes with `slug` navigate to `/work/{slug}`.
- **Consequences:** Layout is literal ForceAtlas2 (Jacomy et al.), not Fruchterman–Reingold spring; small graphs stay cheap. Do **not** reintroduce sigma.js / echarts-gl unless explicitly requested.

### ADR-011: Local media volume (no S3)

- **Status:** Accepted (updated)
- **Context:** Admin needs image/video attachments for covers, hover previews, and Six-Beat evidence without cloud object storage.
- **Decision:** Store uploads on named Docker volume `media_data` (`MEDIA_ROOT`); metadata in `media_assets`; Nginx `location /media/` serves the same mount. MIME sniffing + size limit (`MEDIA_MAX_BYTES`, default 20 MiB); allows images + `video/mp4` / `video/webm`; JWT required for mutations. Projects may set `preview_video_url` for home hover previews.
- **Consequences:** Backups must include the volume with Postgres; no CDN transforms/cropper; scale is single-host Compose-friendly.

### ADR-012: Feedback → retrieval policy (not training)

- **Status:** Accepted
- **Context:** Thumbs need a closed product loop without a fake fine-tuning cluster.
- **Decision:** Aggregate **down** votes per cited source id into Redis `feedback:penalties`; `hybrid_retrieve` soft-multiplies WRRF scores. Admin `POST /admin/chat-feedback/apply` refreshes the policy.
- **Consequences:** Honest “MLOps-lite” story for interviews; no model weights change.

### ADR-013: Public UI bilingual EN/TH (chrome + chat)

- **Status:** Accepted (**dual-run:** optional project `i18n.th` overlays)
- **Context:** Portfolio owner and Thai recruiters need Thai chrome and chat replies without duplicating CMS content.
- **Decision:** Runtime `LocaleService` + static `assets/i18n/{en,th}.json`; header EN|TH toggle; `ChatRequest.locale` steers Gemini via `systemInstruction` (professional Thai/EN policy, GraphRAG-only, keep technical terms in English) and client Voice/TTS (`en-US`/`th-TH`). When `locale=th`, hybrid WRRF biases dense retrieval (multilingual embeddings) over sparse whitespace matching. Admin CMS **chrome** follows the same locale. Profile/project body SoT stays English, with optional lite Thai overlay via `profile.i18n.th`. Reply policy lives in FastAPI `generator.py` (raw Gemini HTTP) — not Genkit. Voice prefers Gemini multimodal STT (`GOOGLE_API_KEY`) then Whisper, then Web Speech; transcript always feeds the normal GraphRAG Ask path (no audio→answer bypass). Chat SSE emits early `status` (`looking_cache` / `retrieving`) for perceived latency; default model `gemini-3.6-flash` (STT `gemini-3.5-transcribe`, TTS `gemini-3.1-flash-tts-preview`).
- **Dual-run (2026-09-22):** Optional `projects.i18n` JSONB (e.g. `th.title`, `th.businessImpact`) for case-study display overlays; CMS body SoT remains English. Admin project edit includes a Thai overlay section; Alembic `0002_projects_i18n` pairs with `schema_patches`.
- **Consequences:** Full CMS bilingual schema remains optional; PyThaiNLP / Neo4j full-text not required while primary body stays English.

### ADR-014: Progressive enhancement and theme preference

- **Status:** Accepted
- **Context:** Motion, images, and color should stay usable when the browser lacks view timelines, the user asks for reduced motion, or the OS theme changes.
- **Decision:** Theme preference is System / Light / Dark (`ThemeService.preference`; resolved `data-theme` is only `light` or `dark`; `data-theme-preference` stores the choice). Both resolved themes use the JARVIS blue palette in `styles.scss` (`--accent`, `--accent-deep`, `--accent-ice`): light is ice surfaces (`#f3f7ff`) with navy ink; dark is royal navy (`#030a24` / `#061552`). A circuit-tile mask on `body` and the speak-stage HUD hide under high contrast. Scroll-driven `.sda-rise` / `.sda-grow` run only under `@supports (animation-timeline: view())` and `prefers-reduced-motion: no-preference`. Heavy widgets use `@defer`; same-origin images use `NgOptimizedImage` with a passthrough `IMAGE_LOADER`. Every animation no-ops under reduced motion; high contrast disables decorative filters.
- **Consequences:** No new animation library. Older browsers keep the IntersectionObserver reveal. Graph chart colors read the resolved theme, not the preference.
