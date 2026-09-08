# AI_Portfolio

Enterprise-grade AI-powered personal portfolio monorepo — **Phases 1–8 complete**, plus polish (micro-interactions, deferred demos, **EN/TH**, UX + GraphRAG chat).

GraphRAG chat (multi-turn, markdown, follow-ups), interactive knowledge graph, on-device YOLOv8 vision, and a full Admin CMS (projects, skills, media uploads on Docker volume, profile) behind a hardened Nginx edge.

## Documentation

| Document | Purpose |
|---|---|
| [docs/README.md](docs/README.md) | **Docs index** |
| [docs/architecture.md](docs/architecture.md) | System topology, pillars, ADRs |
| [docs/data-model.md](docs/data-model.md) | PostgreSQL / Neo4j / Redis |
| [docs/api.md](docs/api.md) | HTTP + SSE API guide |
| [docs/frontend.md](docs/frontend.md) | Angular routes, EN/TH locale, vision, CWV |
| [docs/security.md](docs/security.md) | Isolation, headers, rate limits |
| [docs/runbook.md](docs/runbook.md) | Bring-up, verify, troubleshooting |
| [docs/testing.md](docs/testing.md) | Smoke matrix, Playwright, CI, improve backlog |
| [docs/roadmap.md](docs/roadmap.md) | Phase history + polish waves |
| [docs/blueprint-alignment.md](docs/blueprint-alignment.md) | Vision-doc vs shipped trade-offs |
| [AGENTS.md](AGENTS.md) | Agent / Cursor conventions |
| [contracts/openapi.yaml](contracts/openapi.yaml) | OpenAPI 3.1 contract |

## Stack

| Layer | Choice |
|---|---|
| Frontend | Angular 19 (zoneless / Signals), Tailwind, Fraunces + Sora, ECharts 2D graph, EN/TH `LocaleService` |
| Backend | FastAPI, BackgroundTasks sync, optional Gemini, local media storage |
| Data | PostgreSQL (SoT) + Neo4j (derived) + Redis (cache / limits / feedback penalties) + volume `media_data` |
| Edge ML | YOLOv8 ONNX via onnxruntime-web (WebGPU → WASM; detect + pose) |
| Edge | Nginx + Docker Compose (`/media/` + `client_max_body_size 22m`) |

## Quick start

```bash
cp .env.example .env
docker compose up --build -d

# Optional production overlay
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
```

| Link | Notes |
|---|---|
| http://localhost:18080 | Site (`NGINX_PORT`) |
| http://localhost:18080/api/v1/health | Health |
| http://localhost:18080/work/graph-rag-portfolio-platform | Seeded case study |
| http://localhost:18080/graph | Knowledge graph |
| http://localhost:18080/chat | GraphRAG (locale, history, markdown, follow-ups, Gemini STT Voice → Ask) |
| http://localhost:18080/vision | Edge vision |
| http://localhost:18080/admin/login | CMS login |
| http://localhost:18080/admin | CMS hub (projects / skills / media / profile) |
| http://localhost:18080/api/v1/profile | Public profile JSON |

Admin login (PowerShell):

```powershell
Invoke-RestMethod -Uri http://localhost:18080/api/v1/admin/auth/login -Method Post `
  -ContentType "application/json" `
  -Body '{"email":"admin@example.com","password":"change-me"}'
```

Credentials come from `.env` (`ADMIN_EMAIL` / `ADMIN_PASSWORD`).

### Local Angular (optional)

```bash
cd apps/web
npm run sync-ort
npm run fetch-model
npm start
```

Proxies `/api` → `http://localhost:18080`. Use the Compose site for Vision (COOP/COEP).

### Verify

```bash
python scripts/verify_all.py
```

Playwright (Compose up): `cd e2e && npm test` — smoke includes EN|TH lang toggle.

CI runs the same smoke suite on GitHub Actions (plus web/API build checks and Playwright e2e).
