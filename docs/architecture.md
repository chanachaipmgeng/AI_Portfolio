# AI_Portfolio — System Architecture

**Status:** Phases 1–7 implemented (see [roadmap.md](./roadmap.md)).  
Reference blueprint: [Full System Architecture Blueprint](https://docs.google.com/document/d/12p8x1f-M_MW1JYF2Y2xIJlv0Fjjmnlwi/edit)

Docs index: [README.md](./README.md)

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
| Cache / rate limit | Redis (semantic cache list + sliding-window chat limit) |
| Embeddings (v1) | Deterministic local hashing-trick vectors (64-d) — offline, no GPU required |
| Browser ↔ Neo4j | Never direct; all graph access via FastAPI |
| Admin surface | Same Angular SPA under `/admin` (JWT) |
| Edge ML | YOLOv8 ONNX in-browser; frames never leave the device |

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
  gemini[Gemini optional]

  browser --> nginx
  nginx --> web
  nginx --> api
  api --> pg
  api --> neo
  api --> redis
  api -.->|if GOOGLE_API_KEY| gemini
  web -.->|ONNX WebGPU / WASM Worker| browser
```

## Five pillars

| Pillar | Tech | Role |
|---|---|---|
| AI-Optimized Frontend | Angular 19 Zoneless, Signals, Tailwind, JSON-LD | Six-Beat case studies; scraper-friendly markup |
| GraphRAG Chatbot | FastAPI, hybrid retrieval, optional Gemini, Redis | WRRF fusion + SSE + semantic cache |
| Knowledge Graph Workspace | sigma.js, graphology, WebGL | Pre-computed metrics; interactive force layout |
| Edge Computer Vision | YOLOv8 ONNX, WebGPU / WASM SIMD, Web Worker | On-device detection; adaptive frame dropping |
| Admin CMS & Persistence | PostgreSQL, Neo4j, BackgroundTasks | Polyglot write path with sync status |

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
          chat/
          vision/                 # worker + ORT session
          admin/
      public/
        models/                   # yolov8n.onnx (fetched; not in git)
        ort/                      # ORT WASM (synced from node_modules)
    api/                          # FastAPI
      app/
        main.py                   # lifespan, middleware, exception handlers
        api/v1/                   # health, projects, graph, chat, admin
        core/                     # settings, security, redis, rate_limit, logging
        services/
          rag/                    # hybrid retrieve + generator
          graph/                  # workspace + metrics/sync writes
          sync/                   # BackgroundTasks project sync
          embeddings/             # local hashing embeddings
        persistence/
          postgres/
          neo4j/
  contracts/openapi.yaml
  infra/
    nginx/
      nginx.conf                  # edge: headers, limits, cache, SSE
      web.conf                    # static SPA container
      security-headers.conf
    docker/
      Dockerfile.api
      Dockerfile.web
  scripts/                        # verify_*, fetch-yolo, sync-ort
  docs/                           # this folder
  docker-compose.yml
  docker-compose.prod.yml
  .env.example
```

## Frontend routes

See [frontend.md](./frontend.md) for detail.

| Route | Responsibility |
|---|---|
| `/` | Brand hero + selected work |
| `/work/:slug` | Six-Beat case study |
| `/graph` | Knowledge graph workspace |
| `/chat` | GraphRAG SSE client |
| `/vision` | Edge YOLO playground |
| `/admin/**` | CMS + sync retry |

## Backend API surface

Routers under `apps/api/app/api/v1/` — full table in [api.md](./api.md).

### RAG pipeline (implemented)

1. Dense retrieval — cosine over Neo4j node embeddings (local vectors)
2. Sparse retrieval — Cypher full-text / keyword-style matching
3. Graph traversal — multi-hop along skill/project/tech edges
4. Weighted Reciprocal Rank Fusion (WRRF)
5. Answer stream — Gemini when `GOOGLE_API_KEY` is set; otherwise grounded template SSE

### Sync pipeline

1. Admin write → PostgreSQL; `neo4j_sync_status = PENDING`
2. `BackgroundTasks`: local embeddings, Neo4j upsert, degree centrality + Louvain (stored as `leidenCommunity`)
3. Status → `SYNCED` or `FAILED` (+ `sync_error` / `sync_logs`); Admin Retry

### Cost & safety controls

- Redis sliding window: **5 / min / IP** on chat (+ Nginx zone)
- Semantic cache: cosine ≥ **0.92** over last 100 entries (24h TTL)
- Nginx: chat / auth / api rate zones, connection limit, COOP/COEP + security headers  
  Details: [security.md](./security.md), [runbook.md](./runbook.md)

## Deployment

| Component | Configuration |
|---|---|
| Nginx | Headers, gzip, SSE no-buffer, immutable static cache, multi-zone `limit_req` |
| Docker networks | `edge` (nginx/web/api); `data` internal (postgres/redis/neo4j + api) |
| Compose | `docker-compose.yml` + optional `docker-compose.prod.yml` |
| Verify | `scripts/verify_hardening.py`, `verify_chat.py`, `verify_redis_limit.py` |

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

- **Status:** Accepted
- **Decision:** In-process sync jobs; mitigate with `FAILED` + Retry + sync logs.

### ADR-004: Admin inside the public SPA

- **Status:** Accepted
- **Decision:** `/admin/**` in the same Angular app with JWT.

### ADR-005: Browser never talks to Neo4j

- **Status:** Accepted
- **Decision:** Graph UI uses only `GET /api/v1/graph/workspace`.

### ADR-006: Zoneless Angular + Signals

- **Status:** Accepted
- **Decision:** Zoneless CD for INP; Signals as primary state.

### ADR-007: Edge vision stays on-device

- **Status:** Accepted
- **Decision:** YOLOv8 ONNX in Worker; WebGPU → WASM; adaptive frame drop; COOP/COEP required.

### ADR-008: Local embeddings for v1 GraphRAG plumbing

- **Status:** Accepted
- **Context:** Avoid hard dependency on paid embedding APIs for portfolio demo reliability.
- **Decision:** 64-d hashing-trick embeddings for sync, dense retrieve, and semantic cache.
- **Consequences:** Retrieval quality is demo-grade; swap for a hosted embedding model later without changing the PG/Neo4j write path.
