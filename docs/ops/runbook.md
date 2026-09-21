# Operations runbook

Day-2 operations for AI_Portfolio (Phases 1–8). Related: [security.md](../system/security.md), [api.md](../system/api.md).

## Bring-up

```bash
cp .env.example .env   # first time; rotate secrets for any public host

# Dev / local demo
docker compose up --build -d

# Production overlay (restart, log rotation, memory caps, APP_ENV=production)
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
```

Site: `http://localhost:${NGINX_PORT:-18080}`

For a public deployment, put TLS (HTTPS) on the host load balancer or reverse proxy in front of the Compose `nginx` service. Local Compose intentionally serves plain HTTP on the published port.

| URL | Purpose |
|---|---|
| `/` | Portfolio home |
| `/work/graph-rag-portfolio-platform` | Seeded Six-Beat case study |
| `/graph` | Knowledge graph |
| Ask dock (FAB / tab) | GraphRAG chat panel |
| `/vision` | On-device YOLO |
| `/admin/login` | CMS |
| `/admin` | CMS hub (projects, skills, media, profile) |
| `/resume.html` | Print resume (profile API + projects impact) |
| `/media/...` | Uploaded CMS images/videos (volume `media_data`; max ~20 MiB) |
| `/api/v1/health` | Dependency health |

Default admin: `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env` (example: `admin@example.com` / `change-me`).

### Vision assets (if developing web outside Docker)

```bash
cd apps/web
npm run sync-ort
npm run fetch-model
```

Docker web image fetches/copies these during build when missing.

## Network isolation

| Network | Members | Reachability |
|---|---|---|
| `edge` | `nginx`, `web`, `api` | Published via Nginx only |
| `data` (`internal: true`) | `postgres`, `redis`, `neo4j`, `api` | Not reachable from host or `web` |

Postgres / Redis / Neo4j publish **no** host ports.

## Security headers (edge Nginx)

- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Embedder-Policy: credentialless`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(self), microphone=(self), geolocation=()`

Snippet: [`infra/nginx/security-headers.conf`](../../infra/nginx/security-headers.conf)

## Rate limits

| Path | Layer | Limit |
|---|---|---|
| `POST /api/v1/chat/stream` | Nginx `chat_limit` + Redis | 5 req/min/IP (burst 2) |
| `POST /api/v1/admin/auth/login` | Nginx `auth_limit` | 10 req/min/IP (burst 3) |
| `POST /api/v1/admin/auth/face-login` | Nginx `auth_limit` + Redis | 10 req/min/IP |
| `/api/*` | Nginx `api_limit` | 60 req/min/IP (burst 30) |
| Any client | Nginx `limit_conn` | 40 concurrent/IP |

Expect HTTP **429** on chat when exceeded (`Retry-After: 60`).

## Caching & SSE

- Hashed static / WASM / ONNX: `Cache-Control: public, max-age=604800, immutable`
- Non-hashed `*.svg` (architecture diagrams): `max-age=3600` **without** `immutable` (edge + web Nginx); SPA also bumps via `mediaUrl(?v=)`
- HTML / SPA shell: `no-cache`
- Chat SSE: `proxy_buffering off`, `X-Accel-Buffering: no`, long read timeout
- Chat semantic cache (`semcache:chat:entries` and `semcache:chat:index`): flushed after successful project Neo4j sync and Admin profile save

## Embeddings / vector index recovery

After changing `EMBEDDING_PROVIDER` or rotating `GOOGLE_API_KEY` availability:

1. `docker compose up -d --build api` (startup ensures vector index dims, marks stale projects `PENDING`, re-embeds)
2. Confirm `python scripts/verify_vector_index.py` (names + expected dim 768|64 + ONLINE/POPULATING)
3. Admin → Sync Retry for any remaining `FAILED` rows
4. Chat Ask once; logs should show `semcache_miss` then later hits for near-duplicate questions

Do **not** rely on Google→local silent fallback when provider is `google` — sync fails closed so 64-d vectors cannot corrupt a 768-d index.

## Observability

- `APP_ENV=production` → JSON stdout logs
- Every response: `X-Request-ID`
- Sync: `event=sync_failed` / `sync_synced`; failures also in `sync_logs` + `projects.sync_error`
- Chat: `event=chat_rate_limited` / `chat_stream_error` / `semcache_hit` / `semcache_miss` / `chat_timings`; SSE `{type:"error"}` on stream failure; `done.embedMs` / `retrieveMs` / `generateMs`

```bash
docker compose logs -f api
docker compose logs -f nginx
docker compose ps
```

## Secrets checklist

Before public deploy, rotate:

- `JWT_SECRET`
- `ADMIN_PASSWORD`
- `POSTGRES_PASSWORD`
- `NEO4J_PASSWORD` (≥ 8 chars)
- `GOOGLE_API_KEY` (optional; powers chat + embeddings + Gemini STT)
- `GEMINI_MODEL` (default `gemini-3.6-flash`; free AI Studio keys have no Pro quota, so Pro ids only add 429 retries. Fallbacks: `gemini_models.GEMINI_MODEL_FALLBACKS`)
- `GEMINI_LIGHT_MODEL` (default `gemini-3.5-flash-lite`; query rewrite / rerank / follow-up chips, own RPM bucket)
- `GEMINI_STT_MODEL` (default `gemini-3.5-transcribe`; then audio-capable Flash via `GEMINI_STT_FALLBACKS`)
- `OPENAI_API_KEY` (optional Whisper STT fallback when Google key absent)
- `CORS_ORIGINS` → public origin only

Production overlay disables FastAPI `/docs` and OpenAPI HTTP routes.

## Volumes

| Volume | Contents |
|---|---|
| `postgres_data` | Source-of-truth CMS DB |
| `neo4j_data` | Derived graph |
| `media_data` | Admin-uploaded images (`/media/…`) |

Back up `media_data` with Postgres dumps when migrating hosts (`docker run --rm -v ai_portfolio_media_data:/data -v ${PWD}:/backup alpine tar czf /backup/media.tgz -C /data .`).

## Schema changes (Alembic + patches)

Startup still runs `Base.metadata.create_all` then `ensure_schema_patches`, then
`run_alembic_upgrade()` (`apps/api/alembic/`, head includes `0002_projects_i18n`).
Pair `models.py` changes with `schema_patches.PATCH_STATEMENTS` **and** a new Alembic
revision until patches are retired.

1. Add the column to the SQLAlchemy model.
2. Add `ALTER TABLE … ADD COLUMN IF NOT EXISTS …` (and any backfill) to
   `schema_patches.py`. `NOT NULL` needs a `DEFAULT` so existing rows backfill
   safely.
3. Add a matching Alembic revision (prefer `IF NOT EXISTS` while dual-running).
4. Guard with `python scripts/verify_schema.py`.

Manual upgrade (API container or local `apps/api` with `DATABASE_URL`):

```bash
cd apps/api && alembic upgrade head
```

## Prometheus metrics

- Scrape `GET /metrics` on the API (or via Nginx `location = /metrics`).
- Optional Compose: `docker compose --profile observability up -d prometheus`
  (port `${PROMETHEUS_PORT:-19090}`).

## Observability / optional stacks

- Kafka: `docker compose --profile kafka up -d` + `KAFKA_ENABLED=1` (long-lived producer + Redis audit)
- Dense backend: `DENSE_BACKEND=pgvector` stores 768-d on sync and tries ANN first (Neo4j fallback)
- Generator: `GENERATOR_BACKEND=genkit` (Python stub delegates to raw stream)
- Playbook: [pgvector-kafka-dual-run.md](./pgvector-kafka-dual-run.md)

## Schema changes (legacy note)

Previously documented as “no Alembic” — superseded by dual-run above. Original patch flow:
only creates **missing tables** — it never alters one that already exists, so a
column added to `models.py` reaches fresh databases only. Long-lived volumes
(`postgres_data`) keep the old shape until an explicit `ALTER TABLE` ships.

Adding a field to an existing table:

1. Add the column to `apps/api/app/persistence/postgres/models.py`.
2. Add `ALTER TABLE … ADD COLUMN IF NOT EXISTS …` to `PATCH_STATEMENTS` in
   `schema_patches.py`. `NOT NULL` needs a `DEFAULT` so existing rows backfill
   (`gallery JSONB NOT NULL DEFAULT '[]'::jsonb`). Add `CREATE INDEX IF NOT
   EXISTS` in the same list when the column is filtered on.
3. Mirror it through Pydantic → `contracts/openapi.yaml` → the Angular interface.
4. `docker compose up -d --build api` (the image bakes the source; `restart`
   alone keeps the old code), then `python scripts/verify_schema.py`.

Both directions are guarded: startup logs `Schema drift after patches` when a
mapped column is absent, and `verify_schema.py` fails the smoke suite on it.

Fields on `profile_settings.payload` (avatar, resume URL, availability, years, languages, certification/education evidenceUrl)
live inside JSONB and need no DDL — Pydantic defaults cover rows saved before
the field existed.

## Verify

```bash
python scripts/verify_all.py
# or individually:
python scripts/verify_health.py
python scripts/verify_schema.py
python scripts/verify_contract.py
python scripts/verify_projects.py
python scripts/verify_graph.py
python scripts/verify_admin_sync.py
python scripts/verify_chat.py
python scripts/verify_hardening.py
python scripts/verify_redis_limit.py
```

Set `BASE_URL` if not using `http://localhost:18080`.

Full matrices: [testing.md](./testing.md).

## CI

On every push/PR to `master`, GitHub Actions runs web build, API compile, Compose `verify_all`, and Playwright e2e (see `.github/workflows/ci.yml`). This fulfills the blueprint’s unified CI/CD intent without a GitLab migration.

## Troubleshooting

| Symptom | Check |
|---|---|
| `nginx` exits / 502 | `docker compose logs nginx api web`; wait for `api` healthy |
| Graph empty | Admin project `neo4j_sync_status`; retry sync; Neo4j healthy |
| Chat always 429 | Wait 60s; Redis key `ratelimit:chat:*`; reduce probe scripts |
| Vision model 404 | Rebuild `web` image or run `fetch-model` / `sync-ort` |
| Media 404 after upload | Confirm `media_data` mounted on both `api` and `nginx`; check `/media/` location |
| SharedArrayBuffer / ORT threads fail | Confirm COOP/COEP on HTML (Compose URL, not bare `ng serve`) |
| Vision “Model could not load: no available backend found … Failed to fetch dynamically imported module …/ort/*.mjs” | `curl -I /ort/ort-wasm-simd-threaded.mjs` must be `Content-Type: application/javascript` (`types { application/javascript mjs; }` in `infra/nginx/web.conf`); after editing bind-mounted nginx configs run `docker compose exec nginx nginx -s reload`; a browser that cached the old `octet-stream` response needs a hard reload |
| Gemini not used | Empty `GOOGLE_API_KEY` → grounded fallback is expected |
| Gemini / Voice 404 | `gemini-1.5-*` and `gemini-2.5-*` are retired for new keys. Set `GEMINI_MODEL=gemini-3.6-flash`; recreate `api`; STT prefers Gemini then Whisper |
| Chat slow to first token | Healthy is ~2 s (`status: generating` shows meanwhile). Log `Gemini stream status=429 model=…; trying next` on the primary means its per-minute bucket is empty — the next Flash model answers with no sleep. `no first byte within 10s` is an upstream tail (50 s seen on `gemini-3.6-flash`); the cascade already moved on. If every Ask shows these, probe candidates (`GET …/v1beta/models` with `x-goog-api-key`, then a one-line `generateContent` each) and change `GEMINI_MODEL` |
| Follow-ups retrieve poorly | `query rewrite timed out` in the log: the lite model (`GEMINI_LIGHT_MODEL`) exceeded `REWRITE_TIMEOUT_S` (2.5 s). Point it at another lite id or raise the budget |
| Speech 503 | `POST /api/v1/chat/tts` tries `gemini-3.1-flash-tts-preview` then `gemini-2.5-pro-preview-tts`, 12 s each. 503 means both failed or timed out; the page falls back to browser speech for that sentence |
| Voice input failed | `GET /api/v1/chat/stt` should show `provider: gemini` or `whisper`. A Gemini 429 on `gemini-3.5-transcribe` should log `trying next`, not fail the request. `heard no speech` + 200 with empty text is silence, by design. 502 means every model failed |

## Core Web Vitals notes

- Fonts: non-blocking load in `apps/web/src/index.html`
- Hero: `fetchpriority="high"` on architecture SVG
- Motion: `prefers-reduced-motion` respected
- `@defer` (idle constellation; viewport radar / gallery / graph Jump card), `NgOptimizedImage` with same-origin `IMAGE_LOADER` passthrough, and `content-visibility: auto` on long home/profile sections
- Home and graph page SCSS may exceed the 8 kB component style budget; those warnings are accepted
- See [frontend.md](../system/frontend.md)
