# API reference

Base path: **`/api/v1`** (behind Nginx). Contract file: [`contracts/openapi.yaml`](../../contracts/openapi.yaml).

When `APP_ENV=production`, interactive `/docs` and `/openapi.json` are disabled; use the YAML contract instead.

All responses include **`X-Request-ID`** (generated if the client does not send one).

---

## Public

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Liveness + dependency probes (Postgres / Redis / Neo4j) |
| `GET` | `/projects` | Published projects (`limit`, `offset`, `featured=true` caps at 5, plus `category` / `skill` / `skillCategory` / `q` filters) |
| `GET` | `/projects/facets` | Filter options for the work index (categories, skills grouped by category, totals) |
| `GET` | `/projects/{slug}` | Six-Beat case study detail |
| `GET` | `/profile` | Public profile CMS payload |
| `GET` | `/graph/workspace` | Pre-computed nodes/edges for ECharts 2D graph (incl. optional Project `slug`) |
| `POST` | `/chat/stream` | GraphRAG answer as SSE (`locale`, optional `history`) |
| `GET` | `/chat/stt` | Server STT availability (`gemini` \| `whisper` \| `none`) |
| `POST` | `/chat/transcribe` | Multipart voice → text (Gemini preferred, Whisper fallback) |
| `POST` | `/chat/feedback` | Thumbs (`up`/`down`); a down schedules a debounced penalty refresh (Admin Apply stays immediate) |

### Work index (`GET /projects`, `GET /projects/facets`)

`/projects` powers both the home page (`featured=true`) and the full work index. Filters combine with AND; repeat `skill` to require every listed slug:

```http
GET /api/v1/projects?category=Enterprise%20Platform&skill=angular&skill=fastapi&q=dashboard
```

| Param | Notes |
|---|---|
| `category` | Exact `Project.category`, e.g. `Enterprise Platform` |
| `skill` | Skill slug, repeatable (all must match) |
| `skillCategory` | Skill grouping, e.g. `AI`, `Frontend` |
| `q` | Free text over title + summary (max 120 chars) |

Each `ProjectSummary` carries the browse metadata used by the index cards: `category`, `client`, `period`, and `gallery` (ordered `{ url, altText, caption }` slides; falls back to `coverImageUrl` when empty).

`/projects/facets` returns the option lists — `categories`, `skills` (each with its `category`), `skillCategories`, and `total` — each with a project `count` so the UI can render chips without scanning the whole list.

### Chat SSE (`POST /chat/stream`)

Request body:

```json
{ "question": "How do you sync PostgreSQL to Neo4j?", "locale": "en", "history": [] }
```

Implementation: `services/chat/stream.iter_chat_events` yields event dicts; `api/v1/chat.py` applies the chat rate limit and wraps them as SSE. Request/response models live in `schemas/chat.py`.

Optional `locale`: `en` (default) or `th` — steers Gemini `systemInstruction` (versioned in `services/rag/prompts.py`, echoed as SSE `meta.promptVersion`) + grounded fallback, and biases WRRF toward dense retrieval when `th`. Optional `history` (up to 6 prior `{role,text}` turns) enables multi-turn context; **semantic cache is skipped** when history is non-empty, and the latest question is rewritten into a standalone retrieval query (lite Gemini model, 2.5s timeout, otherwise the raw question). The answer still uses the original question plus history. `RAG_RERANK=1` listwise-reranks the top 8 fused hits (2s timeout, else WRRF order); default is off. Speak TTS uses matching BCP-47 tags. Voice prefers **Gemini STT** (`GOOGLE_API_KEY`) via `POST /chat/transcribe`, else **OpenAI Whisper** (`OPENAI_API_KEY`), else browser Web Speech. After a successful transcript the UI auto-asks GraphRAG (does not skip retrieval).

Generation model: `GEMINI_MODEL` (default `gemini-3.6-flash`) streams first with `thinkingConfig.thinkingLevel = minimal` (grounded QA gains nothing from deliberation; measured TTFB 4.0 s → 1.7 s). Any non-200 (404 retired, 429 empty bucket, 5xx overloaded) or no first byte within 10 s moves straight to the next id in `gemini_models.GEMINI_MODEL_FALLBACKS` (`gemini-3.6-flash` → `gemini-3-flash-preview` → `gemini-3.5-flash-lite` → `gemini-flash-lite-latest` → `gemini-3.5-flash`) — no sleep on 429, because each model has its own per-minute bucket. A 400 retries that one model once without `thinkingConfig` (for a user-supplied id that rejects it). If a stream stalls after tokens were already sent, the answer finishes with what arrived. Emits SSE `status: generating` between retrieval and the first token. Side calls — query rewrite, `RAG_RERANK`, follow-up chips — use `GEMINI_LIGHT_MODEL` (default `gemini-3.5-flash-lite`, ~1 s) through `gemini_light_cascade` so they never spend the answer model's quota.

Early SSE `status` events: `looking_cache` only when semantic cache is eligible (no `history`); otherwise the stream starts at `retrieving`. An exact-question hash hit skips the embedding call. On a miss, one in-process singleflight leader embeds, retrieves, and generates; identical in-flight Asks wait and replay that answer instead of calling Gemini again. Query embedding uses `RETRIEVAL_QUERY` once and is reused for semantic cache cosine + dense retrieve + cache store. Dense Project and Skill ANN queries run in parallel; sparse uses the Neo4j full-text index `portfolio_text` (CONTAINS scan if the index is down). Successful project sync **and** Admin profile save invalidate the Redis semantic cache.

### Chat STT (Gemini / Whisper)

```http
GET /api/v1/chat/stt
→ { "available": true, "provider": "gemini", "maxBytes": 4194304 }

POST /api/v1/chat/transcribe
Content-Type: multipart/form-data
file=<webm/wav/mp3>, locale=th
→ { "text": "…", "provider": "gemini", "language": "th" }
```

Provider priority: `GOOGLE_API_KEY` → Gemini (`GEMINI_STT_MODEL`, default `gemini-3.5-transcribe`, + audio `inline_data`; then `gemini-3.5-flash` → `gemini-3.5-flash-lite` → `gemini-flash-lite-latest` from `gemini_models.GEMINI_STT_FALLBACKS`, 20 s per model). A 404, 429, or 5xx tries the next model in the cascade instead of failing the request. Silence on the dedicated transcriber returns **200** with `text: ""` and stops there — cascading an empty result to a general model only invites it to invent a word (the UI shows "nothing heard", not retryable). If every Gemini model fails and `OPENAI_API_KEY` is set, Whisper is the fallback. Uses a **separate** STT rate limit (`STT_RATE_LIMIT_PER_MINUTE`, default 10/min/IP) so Voice does not consume Ask quota. Returns **503** when neither key is set, and **429** when Gemini's quota is exhausted after the cascade.

### Chat speech (`GET` / `POST /chat/tts`)

```http
GET /api/v1/chat/tts
→ { "providers": ["gemini","elevenlabs"], "voices": [{ "id", "label", "locale" }], "defaultVoiceId": "…" }

POST /api/v1/chat/tts
Content-Type: application/json
{ "text": "One sentence already written by GraphRAG.", "locale": "en", "voiceId": "optional-elevenlabs-id", "provider": "optional gemini|elevenlabs" }
→ audio/wav (Gemini, 16-bit mono 24 kHz) or audio/mpeg (ElevenLabs)
X-TTS-Provider: gemini | elevenlabs
```

Speaks text the client already has. It does not retrieve or answer. Provider order: `TTS_PROVIDER=auto` (default) tries Gemini then ElevenLabs; `gemini` / `elevenlabs` force one backend. Optional request `provider` sticks a Speak turn to one backend (web client sends the first successful `X-TTS-Provider` on later chunks so the voice does not swap mid-answer). Gemini (`GEMINI_TTS_MODEL`, default `gemini-3.1-flash-tts-preview`; free keys have no Pro TTS quota so `gemini-2.5-pro-preview-tts` stays out of the default cascade; `gemini-2.5-flash-preview-tts` answers 400 on new keys and is out; voice `GEMINI_TTS_VOICE` / `Kore`) when `GOOGLE_API_KEY` is set, 12 s per model (15 s cool-down after a stall). The Gemini path wraps the transcript in a calm/slightly-slower style prompt (locale-aware). ElevenLabs (`ELEVENLABS_API_KEY` + `ELEVENLABS_VOICE_ID`) uses the streaming TTS endpoint (`optimize_streaming_latency=3`) buffered to a full MPEG clip; optional request `voiceId` overrides the env default. Redis caches per provider for 7 days (`tts:gemini:v3:` / `tts:elevenlabs:v1:`). Third rate bucket `TTS_RATE_LIMIT_PER_MINUTE` (default 12). **503** when every speech backend is unavailable or too slow. The browser `speechSynthesis` voice remains the client fallback (rate ~0.88, pinned OS voice per locale) with a short gap between sentence chunks; the web client allows up to two in-flight TTS fetches (10 s abort), persists the ElevenLabs voice picker (`ai_portfolio_tts_voice`), and pauses server speech for 60 s after a 429/503 so remaining chunks use the browser voice.

Event payload shapes (`data: {...}`):

| `type` | Fields | Meaning |
|---|---|---|
| `status` | `stage` (`looking_cache` \| `retrieving` \| `generating`) | Early progress before first token |
| `meta` | `cached`, `promptVersion`, `sources` (`id`, `label`, `kind`, `score`, `channel`, `snippet`, optional `slug` for Project) | Stream start / cache hit |
| `token` | `text` | Incremental answer chunk |
| `done` | `answer`, `cached`, `sources` (same shape as meta), `embedMs`, `retrieveMs`, `generateMs` | Final answer. Phase times are milliseconds; cache hits set retrieve and generate to 0 |
| `suggestions` | `items` (string[]) | Follow-up chips after `done`, including cache hits (fallback chips, no extra model call) |
| `error` | `message`, `detail` (generic), optional `requestId` | Stream failure (no internal exception text) |

Rate limit: **5 chat requests / minute / IP** (Redis + Nginx outer shield); STT uses its own bucket.  
HTTP **429** with `Retry-After: 60` and `X-RateLimit-Remaining: 0` when exceeded.  
Successful streams include `X-RateLimit-Remaining`.

Semantic cache: list key `semcache:chat:entries` plus exact hash index `semcache:chat:index` (max 100, TTL 24h, both deleted on invalidate). Hit when the hash matches, or cosine similarity of the **same embedding provider** (Google 768-d or local 64-d) ≥ **0.92** **and** entry `locale` matches the request (`en`|`th`; legacy entries without `locale` count as `en`) **and** entry `provider` matches. Identical questions already in flight share one leader (`begin_singleflight`). Structured logs emit `semcache_hit` / `semcache_miss` and `chat_timings` (`embed_ms`, `retrieve_ms`, `generate_ms`). SSE `done` echoes those durations as `embedMs` / `retrieveMs` / `generateMs`.

Without `GOOGLE_API_KEY` (and without AI core cutover), the generator streams a grounded template from retrieved graph hits (no Gemini call).

### AI core cutover (optional)

When `AI_CORE_API_KEY` is set and a gateway base resolves — either explicit `AI_CORE_URL` or derived from `AI_CORE_MGMT_URL` as `{mgmt}/v1/core/gateway` (explicit wins) — the API routes provider edge calls to the shared **ai-core-service** gateway:

| Portfolio path | Core endpoint |
|---|---|
| Embeddings (`embed_texts`) | `POST /v1/embeddings` |
| `POST /chat/transcribe` | `POST /v1/stt` |
| `POST /chat/tts` | `POST /v1/tts` |
| Side calls (`gemini_complete`) | `POST /v1/llm/generate` |
| Answer stream (`_stream_gemini`) | `POST /v1/llm/stream` |

GraphRAG retrieve, prompts, semantic cache, and rate limits stay in this API. Leave the API key empty or omit both URL envs to keep the legacy direct Gemini/Whisper/ElevenLabs path.

**Per-call direct fallback** (`AI_CORE_DIRECT_FALLBACK`, default `true`): when the core cannot serve one call — unreachable, 5xx, an `error` SSE event with no tokens, or local-hash embeddings while `EMBEDDING_PROVIDER` resolves to `google` — that call uses this API's own `GOOGLE_API_KEY` (or Whisper for STT) instead. The Google path keeps `gemini-embedding-001` at 768-d, so the Neo4j index stays valid. Set it to `false` to fail closed (embeddings raise, answers stream the grounded template, STT returns 502).

**Local stack on the shared network:** `docker compose -f docker-compose.yml -f docker-compose.ai-core.yml up -d --build`. The overlay joins `api` to the external `ai-core-net` network and reads the untracked `.env.ai-core` that `ai-core-service/scripts/bootstrap-projects.ps1` writes (project id `ai-portfolio`, scopes `gateway` + `rag`). For live Gemini through the core, the ai-core gateway needs its own `GOOGLE_API_KEY`; without it the fallback above keeps chat on direct calls.

### Ecosystem status (public)

`GET /ecosystem/ai-core` → `AiCoreStatusResponse` `{enabled, mode: off|mgmt|gateway, ok, checkedAt, processes[{id, state: up|down|no-access, latencyMs}], routed[]}`. Cached 30 s in-process and via `Cache-Control`. With `AI_CORE_MGMT_URL` it asks `/v1/mgmt/status` first; a scoped project key gets 401 there, so it probes `{mgmt}/health` and `{mgmt}/v1/core/{gateway|face|vision|registry}/health` — 401/403 is `no-access` (up, outside this site's scopes). URLs, keys, and upstream error text are never returned. `ok` follows the gateway. The case study `ai-core-service-platform` renders it (`shared/ai-core-status.component`, slugs in `AI_CORE_STATUS_SLUGS`).

Retrieval context includes Project Six-Beat fields (`contextText` / methodology / quantified / evidence) and a prepended Person profile hit when available. Hybrid fused top-k defaults to **8**; Gemini `maxOutputTokens` is **900** for a finished conversational turn (`PROMPT_VERSION` `v4` — about 4–8 spoken-style sentences; Thai cites use `(โปรเจกต์: …)`). Transient Gemini failures (429/5xx/404) try the next model in the cascade before grounded fallback. Semantic cache keys include `promptVersion` so a reply-policy bump does not replay older essays.

---

## Admin (JWT bearer)

Routers live under `app/api/v1/admin/` (auth, projects, skills, media, profile). Project create/update apply fields via `services/cms/project_write.apply_project_write` then enqueue Neo4j sync.

Obtain token:

```http
POST /api/v1/admin/auth/login
Content-Type: application/json

{ "email": "admin@example.com", "password": "change-me" }
```

Optional **demo** face login (after hub enroll):

```http
POST /api/v1/admin/auth/face-login
Content-Type: application/json

{ "email": "admin@example.com", "descriptor": [ /* 128 floats from face-api.js */ ] }
```

Cosine similarity must be ≥ `FACE_MATCH_THRESHOLD` (default `0.55`). Password login always remains available. This is a portfolio biometric demo — not a PDPA production enrollment path.
Then: `Authorization: Bearer <access_token>`.

| Method | Path | Description |
|---|---|---|
| `POST` | `/admin/auth/login` | Issue JWT (password) |
| `POST` | `/admin/auth/face-login` | Issue JWT via face descriptor (demo biometric; rate-limited) |
| `GET` | `/admin/auth/face` | Face enrollment status (JWT) |
| `POST` | `/admin/auth/face/enroll` | Store 128-d descriptor as JSONB (JWT) |
| `DELETE` | `/admin/auth/face` | Clear face embedding (JWT) |
| `GET` | `/admin/projects` | All projects + sync status |
| `GET` | `/admin/projects/{projectId}` | Single project |
| `POST` | `/admin/projects` | Create → enqueue Neo4j sync (`ProjectWrite` may include `i18n.th` overlays) |
| `PUT` | `/admin/projects/{projectId}` | Update → enqueue sync (omit/`null` `i18n` clears overlays) |
| `DELETE` | `/admin/projects/{projectId}` | Delete PG + graph cleanup task |
| `GET` | `/admin/skills` | List skills |
| `POST` | `/admin/skills` | Create skill |
| `PUT` | `/admin/skills/{skillId}` | Update skill |
| `DELETE` | `/admin/skills/{skillId}` | Delete (409 if linked) |
| `GET` | `/admin/media` | List uploads |
| `POST` | `/admin/media` | Multipart upload (`file`, optional `altText`) |
| `PATCH` | `/admin/media/{mediaId}` | Update metadata (`altText`) |
| `DELETE` | `/admin/media/{mediaId}` | Delete file + row (409 if referenced) |
| `GET`/`PUT` | `/admin/profile` | Public profile CMS payload |
| `GET` | `/admin/chat-feedback` | Recent chat thumbs |
| `POST` | `/admin/chat-feedback/apply` | Immediate aggregate of downs → Redis `feedback:penalties` (soft-reweight WRRF). A public thumb-down also schedules the same refresh after a 4s debounce. |
| `GET` | `/admin/chat-feedback/penalties` | Top penalized citation source ids |
| `POST` | `/admin/sync/{projectId}/retry` | Re-enqueue sync (`202`) |
| `GET` | `/admin/projects/{projectId}/sync-logs` | Sync audit rows |

Uploaded files live on Docker volume `media_data` and are served at **`/media/...`** by Nginx (`client_max_body_size 22m`).  
Allowed types: jpeg/png/webp/gif/svg+xml + **video/mp4**, **video/webm**; max size `MEDIA_MAX_BYTES` (default **20 MiB**). Settings: `MEDIA_ROOT`, `MEDIA_URL_PREFIX`.

### Profile payload (`GET /profile`)

```json
{
  "name": "…",
  "headline": "…",
  "jobTitle": "…",
  "location": "…",
  "email": "…",
  "linkedIn": "…",
  "github": "…",
  "company": "…",
  "about": ["…"],
  "languages": [{ "name": "Thai", "level": "Native…" }],
  "experience": [{ "title": "…", "org": "…", "period": "…", "location": "…", "logoUrl": "", "bullets": ["…"] }],
  "education": [{ "school": "…", "credential": "…", "period": "…", "detail": "…", "evidenceUrl": "" }],
  "certifications": [{ "title": "…", "evidenceUrl": "/assets/credentials/…" }],
  "availability": "…",
  "yearsExperience": 8,
  "avatarUrl": "/assets/…",
  "resumeUrl": "/resume.html",
  "i18n": { "th": { "name": "…", "languages": [{ "name": "ไทย", "level": "ภาษาแม่…" }] } }
}
```

`experience[].logoUrl` is optional (Admin uploads an employer mark; empty shows a monogram). When `locale=th`, public profile uses `i18n.th.languages` for proficiency copy and falls back to base `languages` when that list is empty. CMS body stays English.

Project list/detail include optional **`coverImageUrl`** and **`previewVideoUrl`** (home hover muted loop). Evidence `url` may be `/media/...` or any external/`/assets/...` URL.

---

## Graph workspace payload (summary)

```json
{
  "nodes": [
    {
      "id": "...",
      "label": "...",
      "type": "Project|Skill|Technology|Person",
      "degreeCentrality": 0.42,
      "leidenCommunity": 1,
      "size": 18,
      "color": "#...",
      "x": 12.3,
      "y": -4.1,
      "slug": "optional-case-study-slug"
    }
  ],
  "edges": [{ "id": "...", "source": "...", "target": "...", "type": "APPLIED_IN" }]
}
```

`leidenCommunity` is the **UI contract field name**. Sync computes **Leiden** communities into that property (Louvain only if `leidenalg` is unavailable). Project nodes may include `slug` for `/work/{slug}` links. See [data-model.md](./data-model.md).

---

## Error shape

```json
{
  "detail": "…",
  "request_id": "uuid"
}
```

Validation errors use FastAPI’s 422 `detail` array plus `request_id`.

---

## Test & improve

Master index: [testing.md](../ops/testing.md)

### Must-pass smoke

| Case | Script / check | Pass when |
|---|---|---|
| Health | `verify_health.py` | `status` is `ok`; postgres/neo4j/redis are `up` |
| Contract drift | `verify_contract.py` | every served operation documented in `contracts/openapi.yaml` with matching property names (path-param and schema naming normalised) |
| Schema drift | `verify_schema.py` | every mapped column exists in Postgres — see [runbook › Schema changes](runbook.md#schema-changes-no-alembic) |
| Projects list + seed | `verify_projects.py` | seed slug present; Six-Beat fields non-empty; facets + `category`/`skill` filters; every cover/slide URL serves and SVGs parse as UTF-8 XML |
| Graph workspace | `verify_graph.py` | nodes/edges; centrality + community + layout `x`/`y` |
| Chat SSE | `verify_chat.py` + `tests/test_chat_stream.py` | `meta`/`token`/`done`; near-dup may cache; 429 within burst; unit event order |
| Admin + sync | `verify_admin_sync.py` | JWT login; projects list; sync status in PENDING/SYNCED/FAILED |
| Profile | Manual / e2e | `GET /profile` returns seeded CMS payload |
| Media upload | Playwright `admin-media` | Login → upload fixture → listed; URL reachable |
| Feedback apply | Manual / admin hub | `POST /admin/chat-feedback/apply` refreshes Redis penalties |

### Manual checklist

- [ ] Chat shows readable message on 429 (no raw JSON dump)
- [ ] Chat SSE `{type:"error"}` shows user-safe message
- [ ] Admin Retry on FAILED re-queues and badge updates
- [ ] Health returns `degraded`/`error` when a dependency is down (JSON `status`)
- [ ] Media delete returns 409 while cover/evidence still references the URL
- [ ] Project write accepts `previewVideoUrl`; public list returns it
- [ ] After apply, downs soft-reweight hybrid retrieval (penalties visible via GET)

### Improve backlog

| Pri | Item | Done when |
|---|---|---|
| P0 | Readable chat 429 / SSE error UX | Done — friendly copy in chat page |
| P0 | Health status consistency | Done — JSON `status`; HTTP 503 when overall `error` |
| P1 | Admin sync feedback | Done — notice banner + PENDING hint + retry busy state |
| P2 | Hosted embeddings | Done — Google embeddings via `EMBEDDING_PROVIDER=auto` |
| P2 | Media + profile APIs | Done — `/admin/media` (20 MiB + video MIME), `/profile`, skills PUT/DELETE |
| P2 | Feedback soft-reweight | Done — apply/penalties + WRRF multiplier |
