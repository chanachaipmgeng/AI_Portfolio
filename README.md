# AI_Portfolio

Enterprise-grade AI-powered personal portfolio monorepo — **Phases 1–8 complete**, plus polish (EN/TH, UX Waves, GraphRAG chat, Sprint 6 voice persona + MediaPipe Hands).

GraphRAG chat (multi-turn, markdown, follow-ups, Gemini TTS, Silero VAD), interactive knowledge graph, on-device vision (YOLOv8 + face-api + Hands), and a full Admin CMS (projects, skills, media uploads on Docker volume, profile) behind a hardened Nginx edge.

## Documentation

Start at **[docs/README.md](docs/README.md)** (index). Layout:

| Area | Path |
|---|---|
| Living system SoT | [docs/system/](docs/system/) |
| Ops / QA / intake | [docs/ops/](docs/ops/) |
| Plans **done** | [docs/planning/done/](docs/planning/done/) (`topic_YYYY-MM-DD.md`) |
| Plans **open** | [docs/planning/open/](docs/planning/open/) (`topic_YYYY-MM-DD.md`) |
| Generated artifacts | [docs/artifacts/](docs/artifacts/) |

| Document | Purpose |
|---|---|
| [docs/system/architecture.md](docs/system/architecture.md) | System topology, pillars, ADRs |
| [docs/system/data-model.md](docs/system/data-model.md) | PostgreSQL / Neo4j / Redis |
| [docs/system/api.md](docs/system/api.md) | HTTP + SSE API guide |
| [docs/system/frontend.md](docs/system/frontend.md) | Angular routes, EN/TH, vision, CWV |
| [docs/system/security.md](docs/system/security.md) | Isolation, headers, rate limits |
| [docs/ops/runbook.md](docs/ops/runbook.md) | Bring-up, verify, troubleshooting |
| [docs/ops/testing.md](docs/ops/testing.md) | Smoke matrix, Playwright, CI |
| [docs/planning/done/improvement-plan_2026-09-20.md](docs/planning/done/improvement-plan_2026-09-20.md) | Sprints 0–6 (closed) |
| [docs/planning/open/ask-first-backlog_2026-09-21.md](docs/planning/open/ask-first-backlog_2026-09-21.md) | Not started / ask-first |
| [AGENTS.md](AGENTS.md) | Agent / Cursor conventions |
| [contracts/openapi.yaml](contracts/openapi.yaml) | OpenAPI 3.1 contract |

## Stack

| Layer | Choice |
|---|---|
| Frontend | Angular 19 (zoneless / Signals), Tailwind, Fraunces + Sora, ECharts 2D graph, EN/TH `LocaleService` |
| Backend | FastAPI, BackgroundTasks sync, optional Gemini, local media storage |
| Data | PostgreSQL (SoT) + Neo4j (derived) + Redis (cache / limits / feedback penalties) + volume `media_data` |
| Edge ML | YOLOv8 ONNX + face-api + MediaPipe Hands via onnxruntime-web / tasks-vision (WebGPU → WASM; detect + pose + face + hands) |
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
| http://localhost:18080/chat | GraphRAG (locale, history, markdown, follow-ups, Voice → Ask → Gemini TTS) |
| http://localhost:18080/vision | Edge vision (YOLO / face / Hands) |
| http://localhost:18080/admin/login | CMS login |
| http://localhost:18080/admin | CMS hub (projects / skills / media / profile) |
| http://localhost:18080/api/v1/profile | Public profile JSON |

Admin login (PowerShell):

```powershell
Invoke-RestMethod -Uri http://localhost:18080/api/v1/admin/auth/login -Method Post `
  -ContentType "application/json" `
  -Body '{"email":"admin@example.com","password":"change-me"}'
```

Verify:

```bash
python scripts/verify_all.py
cd e2e && npm test
```
