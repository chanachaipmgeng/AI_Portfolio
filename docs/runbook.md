# Operations runbook

Production hardening notes for AI_Portfolio (Phase 7).

## Bring-up

```bash
# Dev / local demo
docker compose up --build -d

# Production overlay (restart policy, log rotation, memory caps, APP_ENV=production)
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
```

Site: `http://localhost:${NGINX_PORT:-18080}`

## Network isolation

| Network | Members | Reachability |
|---|---|---|
| `edge` | `nginx`, `web`, `api` | Published via Nginx only |
| `data` (`internal: true`) | `postgres`, `redis`, `neo4j`, `api` | Not reachable from host or `web` |

Postgres / Redis / Neo4j publish **no** host ports. The browser never talks to Neo4j.

## Security headers (edge Nginx)

Verified on HTML and proxied assets:

- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Embedder-Policy: credentialless`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(self), microphone=(), geolocation=()`

Shared snippet: [`infra/nginx/security-headers.conf`](../infra/nginx/security-headers.conf)

## Rate limits

| Path | Layer | Limit |
|---|---|---|
| `POST /api/v1/chat/stream` | Nginx `chat_limit` + Redis | 5 req/min/IP (burst 2) |
| `POST /api/v1/admin/auth/login` | Nginx `auth_limit` | 10 req/min/IP (burst 3) |
| `/api/*` | Nginx `api_limit` | 60 req/min/IP (burst 30) |
| Any client | Nginx `limit_conn` | 40 concurrent connections/IP |

Expect HTTP **429** with `Retry-After` on chat when exceeded.

## Caching & SSE

- Hashed static assets / WASM / ONNX: `Cache-Control: public, max-age=604800, immutable`
- HTML / SPA shell: `no-cache`
- Chat SSE: `proxy_buffering off`, `X-Accel-Buffering: no`, long `proxy_read_timeout`

## Observability

- API emits structured JSON logs when `APP_ENV=production`
- Every response includes `X-Request-ID`
- Sync failures persist to `sync_logs` + `projects.sync_error` and log `event=sync_failed`
- Chat stream failures emit SSE `{type:"error"}` and log `event=chat_stream_error`

```bash
docker compose logs -f api
docker compose logs -f nginx
```

## Secrets checklist

Copy `.env.example` → `.env` and rotate before any public deploy:

- `JWT_SECRET`
- `ADMIN_PASSWORD`
- `POSTGRES_PASSWORD`
- `NEO4J_PASSWORD` (≥ 8 chars)
- `GOOGLE_API_KEY` (optional; chat falls back to grounded template without it)
- `CORS_ORIGINS` must list the public origin only

In production overlay, FastAPI `/docs` and `/openapi.json` are disabled.

## Verify

```bash
python scripts/verify_hardening.py
python scripts/verify_redis_limit.py
```

## Core Web Vitals notes

- Fonts load non-blocking (`display=swap` + preload + print media swap)
- Hero architecture SVG uses explicit dimensions + `fetchpriority="high"`
- Animations respect `prefers-reduced-motion`
- Zoneless Angular + lazy routes keep INP/TBT lower on portfolio pages
