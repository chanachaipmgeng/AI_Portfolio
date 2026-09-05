# AI_Portfolio

Enterprise-grade AI-powered personal portfolio monorepo.

## Docs

| Document | Purpose |
|---|---|
| [docs/architecture.md](docs/architecture.md) | System overview, monorepo layout, ADRs |
| [docs/data-model.md](docs/data-model.md) | PostgreSQL ER, Neo4j schema, Redis keys |
| [docs/roadmap.md](docs/roadmap.md) | Seven-phase implementation plan |
| [contracts/openapi.yaml](contracts/openapi.yaml) | HTTP API contract |

## Stack

- **Frontend:** Angular 19+ (Zoneless / Signals), Tailwind, sigma.js, ONNX WebGPU
- **Backend:** FastAPI, Google Genkit / Gemini, BackgroundTasks sync
- **Data:** PostgreSQL + Neo4j + Redis (polyglot)
- **Edge:** Nginx + Docker Compose

## Phase 1 — run locally

```bash
docker compose up --build -d
```

- Site stub: http://localhost:18080 (override with `NGINX_PORT` in `.env`; default avoided 8080 collisions)
- Health: http://localhost:18080/api/v1/health
- Admin login (PowerShell):

```powershell
Invoke-RestMethod -Uri http://localhost:18080/api/v1/admin/auth/login -Method Post `
  -ContentType "application/json" `
  -Body '{"email":"admin@example.com","password":"change-me"}'
```

Default credentials come from `.env` (`ADMIN_EMAIL` / `ADMIN_PASSWORD`).

See [docs/roadmap.md](docs/roadmap.md) for Phase 2+.
