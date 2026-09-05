# AI_Portfolio

Enterprise-grade AI-powered personal portfolio monorepo.

## Docs

| Document | Purpose |
|---|---|
| [docs/architecture.md](docs/architecture.md) | System overview, monorepo layout, ADRs |
| [docs/data-model.md](docs/data-model.md) | PostgreSQL ER, Neo4j schema, Redis keys |
| [docs/roadmap.md](docs/roadmap.md) | Seven-phase implementation plan |
| [docs/runbook.md](docs/runbook.md) | Production hardening, headers, rate limits |
| [contracts/openapi.yaml](contracts/openapi.yaml) | HTTP API contract |

## Stack

- **Frontend:** Angular 19 (Zoneless / Signals), Tailwind, Fraunces + Sora
- **Backend:** FastAPI, Google Genkit / Gemini, BackgroundTasks sync
- **Data:** PostgreSQL + Neo4j + Redis (polyglot)
- **Edge:** Nginx + Docker Compose

## Phase 1 — run locally

```bash
docker compose up --build -d

# Production overlay
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
```

- Site: http://localhost:18080 (override with `NGINX_PORT` in `.env`)
- Health: http://localhost:18080/api/v1/health
- Featured case study: http://localhost:18080/work/graph-rag-portfolio-platform
- Knowledge graph: http://localhost:18080/graph
- Chat (GraphRAG): http://localhost:18080/chat
- Vision playground: http://localhost:18080/vision
- Admin CMS: http://localhost:18080/admin/login
- Admin login (PowerShell):

```powershell
Invoke-RestMethod -Uri http://localhost:18080/api/v1/admin/auth/login -Method Post `
  -ContentType "application/json" `
  -Body '{"email":"admin@example.com","password":"change-me"}'
```

### Local Angular (optional)

```bash
cd apps/web
npm run sync-ort
npm run fetch-model
npm start
```

Proxies `/api` to `http://localhost:18080`. Vision needs COOP/COEP (use the Compose site at `/vision` for SharedArrayBuffer / multi-thread WASM).

Default credentials come from `.env` (`ADMIN_EMAIL` / `ADMIN_PASSWORD`).

See [docs/roadmap.md](docs/roadmap.md) for phases and [docs/runbook.md](docs/runbook.md) for hardening checks (`python scripts/verify_hardening.py`).
