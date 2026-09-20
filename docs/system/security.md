# Security

## Trust boundaries

```mermaid
flowchart TB
  internet[Internet / Browser]
  nginx[Nginx edge]
  web[Angular static]
  api[FastAPI]
  pg[(PostgreSQL)]
  redis[(Redis)]
  neo[(Neo4j)]

  internet --> nginx
  nginx --> web
  nginx --> api
  api --> pg
  api --> redis
  api --> neo
```

- Only **Nginx** publishes a host port (`NGINX_PORT`, default 18080 locally).
- `postgres`, `redis`, `neo4j` sit on Docker network **`data`** with `internal: true`.
- **`web` never joins `data`** — no DB credentials in the browser bundle.
- Neo4j Bolt is **API-only** (ADR-005).

## Authentication

| Surface | Mechanism |
|---|---|
| Admin CMS (projects, skills, media, profile, sync) | JWT bearer (`JWT_SECRET`, expiry `JWT_EXPIRES_SECONDS`) |
| Public APIs | Unauthenticated (published content + rate limits) |
| `/media/*` | Public read of uploaded files; **no** directory listing; mutations only via admin API |

Rotate secrets before any public deploy (see [runbook.md](../ops/runbook.md)).

## Media uploads

| Control | Detail |
|---|---|
| Auth | JWT required on `POST`/`DELETE /admin/media` |
| Types | `image/jpeg`, `png`, `webp`, `gif`, `svg+xml`, `video/mp4`, `video/webm` (sniffed; extension not trusted alone) |
| Size | `MEDIA_MAX_BYTES` (default **20 MiB**); Nginx `client_max_body_size 22m` |
| Names | UUID + safe extension under `MEDIA_ROOT` (volume-only; not in git) |
| Delete | **409** if URL still referenced as project cover or artifact evidence |

## HTTP hardening (Nginx)

Shared snippet: [`infra/nginx/security-headers.conf`](../../infra/nginx/security-headers.conf)

| Header | Value |
|---|---|
| COOP | `same-origin` |
| COEP | `credentialless` |
| X-Content-Type-Options | `nosniff` |
| X-Frame-Options | `SAMEORIGIN` |
| Referrer-Policy | `strict-origin-when-cross-origin` |
| Permissions-Policy | `camera=(self), microphone=(self), geolocation=()` |

`server_tokens off`; gzip enabled for text assets.

## Rate limiting

| Zone / layer | Target | Limit |
|---|---|---|
| Nginx `chat_limit` + Redis | `POST /api/v1/chat/stream` | 5/min/IP (`ratelimit:chat:{ip}`) |
| Redis STT bucket | `POST /api/v1/chat/transcribe` | 10/min/IP default (`STT_RATE_LIMIT_PER_MINUTE`, `ratelimit:stt:{ip}`) |
| Nginx `auth_limit` | `POST /api/v1/admin/auth/login` | 10/min/IP |
| Redis face-login bucket | `POST /api/v1/admin/auth/face-login` | 10/min/IP default (`FACE_LOGIN_RATE_LIMIT_PER_MINUTE`, `ratelimit:face-login:{ip}`) |
| Nginx `api_limit` | `/api/*` | 60/min/IP |
| Nginx `limit_conn` | all | 40 concurrent/IP |

Redis chat, STT, and face-login limiters are **fixed-window counters** (`ratelimit:{bucket}:{ip}`, 60s TTL).

## Vision privacy

- YOLOv8 and the `/vision` Face playground run entirely client-side (Web Worker / WASM / WebGPU / face-api.js).
- Public playground frames are not uploaded to the API; Face gallery uses IndexedDB on-device.
- Admin Face Login sends only a **128-d float descriptor** (not raw frames) for cosine match against `users.face_embedding` JSONB — demo biometric for the portfolio, not InsightFace+challenge of IVAP.
- Camera permission is required only in the browser; Permissions-Policy allows `camera=(self)`.
- Chat voice input prefers server STT (Gemini/Whisper) then Web Speech; Permissions-Policy allows `microphone=(self)` (same deliberate self-origin stance as the vision camera).
## Production posture

`docker-compose.prod.yml` sets `APP_ENV=production` which:

- Disables FastAPI `/docs`, `/redoc`, `/openapi.json`
- Switches API logs to JSON lines
- Adds restart policies, log rotation, and memory caps

Verify with `python scripts/verify_hardening.py` (also via `python scripts/verify_all.py`).

---

## Test & improve

Master index: [testing.md](../ops/testing.md)

### Must-pass smoke

| Case | Script | Pass when |
|---|---|---|
| Isolation headers | `verify_hardening.py` | COOP/COEP/nosniff/frame/referrer/Permissions-Policy present |
| Request ID | `verify_hardening.py` | `X-Request-ID` on `/api/v1/health` |
| Chat rate limit | `verify_hardening.py` | 429 within ~8 chat posts |
| Auth rate limit | `verify_hardening.py` | Login burst eventually 429 (Nginx `auth_limit`) |
| API rate limit | `verify_hardening.py` | Rapid `/api/v1/health` eventually 429 (`api_limit`) |
| Model cache | `verify_hardening.py` | ONNX HEAD has `Cache-Control` + COEP |

### Manual checklist

- [ ] Prod overlay: `/docs` unavailable when `APP_ENV=production`
- [ ] DB/Redis/Neo4j not published on host ports
- [ ] Vision camera works only with COOP/COEP (Compose URL)

### Improve backlog

| Pri | Item | Done when |
|---|---|---|
| P0 | Hardening script covers Permissions-Policy + auth_limit | Done — asserted in `verify_hardening.py` |
| P1 | api_limit / limit_conn probes | Done — soft `api_limit` 429 probe via rapid `/health` |
| P2 | CI security gate | Done — GitHub Actions `smoke` job runs `verify_hardening` via `verify_all` |
