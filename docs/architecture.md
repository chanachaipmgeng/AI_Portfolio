# AI_Portfolio — System Architecture

Reference blueprint: [Full System Architecture Blueprint](https://docs.google.com/document/d/12p8x1f-M_MW1JYF2Y2xIJlv0Fjjmnlwi/edit)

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
| Cache / rate limit | Redis (semantic cache + token bucket) |
| Browser ↔ Neo4j | Never direct; all graph access via FastAPI |
| Admin surface | Same Angular SPA under `/admin` (auth guard) |
| Coupling | Loose coupling across five architecture pillars |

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
  gemini[Gemini via Genkit]

  browser --> nginx
  nginx --> web
  nginx --> api
  api --> pg
  api --> neo
  api --> redis
  api --> gemini
  web -.->|ONNX WebGPU Worker| browser
```

## Five pillars

| Pillar | Tech | Role |
|---|---|---|
| AI-Optimized Frontend | Angular 19+ Zoneless, Signals, Tailwind, JSON-LD | Six-Beat case studies; AI-scraper-friendly markup |
| GraphRAG Chatbot | FastAPI, Genkit, Gemini, Neo4j, Redis | Hybrid search + SSE streaming + semantic cache |
| Knowledge Graph Workspace | sigma.js, graphology, WebGL | Pre-computed metrics; 60 FPS force layout |
| Edge Computer Vision | YOLOv8 ONNX, WebGPU / WASM SIMD, Web Worker | Client-side detection; adaptive frame dropping |
| Admin CMS & Persistence | PostgreSQL, Neo4j, BackgroundTasks | Polyglot write path with sync status |

## Monorepo layout

```
AI_Portfolio/
  apps/
    web/                          # Angular 19+ zoneless, Tailwind
      src/app/
        core/                     # config, auth, HTTP, SEO/JSON-LD
        shared/                   # UI primitives, six-beat layout
        features/
          home/
          case-studies/
          graph-workspace/
          chat/
          vision/
          admin/
        data/                     # TS models aligned with OpenAPI
      public/
        models/                   # YOLOv8 ONNX (git-lfs or CDN)
    api/                          # FastAPI
      app/
        main.py
        api/v1/                   # routers
        core/                     # settings, security, redis, logging
        domain/                   # entities, enums
        services/
          rag/
          graph/
          sync/
          embeddings/
        persistence/
          postgres/
          neo4j/
        schemas/                  # Pydantic DTOs
  contracts/
    openapi.yaml                  # API source of truth
  infra/
    nginx/nginx.conf
    docker/
  docs/
    architecture.md
    data-model.md
    roadmap.md
  docker-compose.yml
  docker-compose.prod.yml
  .env.example
```

## Frontend routes

| Route | Feature | Responsibility |
|---|---|---|
| `/` | `home` | Profile + quantified results above the fold |
| `/work/:slug` | `case-studies` | Six-Beat case study page |
| `/graph` | `graph-workspace` | `GET /api/v1/graph/workspace` → WebGL graph |
| `/chat` | `chat` | SSE client for GraphRAG |
| `/vision` | `vision` | Worker + adaptive frame drop + concurrency switch |
| `/admin/**` | `admin` | CRUD + sync status + Retry |

### Six-Beat content model

- `problemContext`
- `roleScope`
- `quantifiedResults[]`
- `methodology`
- `evidence[]`
- `lessonsLearned`

Semantic HTML + microformats; quantified stats in parse-friendly elements; architecture-oriented image alt text.

JSON-LD schemas: `Person`, `ProfilePage`, `SoftwareSourceCode` (built in `core/seo` from CMS data).

### Edge vision (client-only)

- Worker loads ONNX; prefer WebGPU, fall back to WASM + SIMD
- Main thread uses `requestAnimationFrame`; do not enqueue a new frame until the worker is free
- Frames never leave the device

## Backend API surface

Routers under `apps/api/app/api/v1/`:

- `projects.py` — public list/detail
- `graph.py` — workspace payload
- `chat.py` — SSE stream (`Cache-Control: no-cache`)
- `admin.py` — CRUD + sync retry
- `health.py`

### RAG pipeline

1. Dense retrieval (vector index on Neo4j)
2. Sparse retrieval (full-text)
3. Graph traversal (Cypher multi-hop)
4. Weighted Reciprocal Rank Fusion (WRRF)
5. Gemini stream via Genkit

### Sync pipeline (lean event-driven)

1. Admin write → PostgreSQL transaction; `neo4j_sync_status = PENDING`
2. `BackgroundTasks`: embeddings, Neo4j upsert, centrality + Leiden
3. Status → `SYNCED` or `FAILED` (+ error log); Admin can Retry

### Cost & safety controls

- Redis token bucket: **5 requests / minute / IP** on chat
- Semantic cache: cosine similarity ≥ **0.92** returns cached answer
- Nginx `limit_req_zone` as outer shield

## Deployment

| Component | Configuration |
|---|---|
| Nginx | COOP/COEP + nosniff/frame/referrer/permissions; SSE no buffering; gzip; static `immutable` cache; chat/auth/api rate zones |
| Docker network | `postgres`, `neo4j`, `redis` private (`data` internal); only `api` may reach them |
| Compose services | `web`, `api`, `postgres`, `neo4j`, `redis`, `nginx` (+ `docker-compose.prod.yml` overlay) |
| Ops | [runbook.md](./runbook.md); `scripts/verify_hardening.py` |

---

## Architecture Decision Records (ADR)

### ADR-001: Monorepo with two apps

- **Status:** Accepted
- **Context:** Portfolio frontend and GraphRAG API share one domain and must stay contract-aligned.
- **Decision:** Single repo with `apps/web` + `apps/api`; OpenAPI in `contracts/` is the shared contract.
- **Consequences:** Simpler versioning and reviews; CI must build both apps.

### ADR-002: PostgreSQL as source of truth

- **Status:** Accepted
- **Context:** CMS updates need ACID guarantees; graph indexes are derived.
- **Decision:** All authoritative writes go to PostgreSQL; Neo4j is rebuilt/updated asynchronously.
- **Consequences:** Eventual consistency; UI must surface `PENDING` / `SYNCED` / `FAILED`.

### ADR-003: Lean BackgroundTasks instead of Kafka/CDC

- **Status:** Accepted
- **Context:** Personal portfolio volume does not justify Kafka/Debezium ops cost.
- **Decision:** FastAPI `BackgroundTasks` (or equivalent in-process jobs) for PG → Neo4j sync.
- **Consequences:** Simpler ops; weaker durability than a broker — mitigate with `FAILED` + Retry and sync logs.

### ADR-004: Admin inside the public SPA

- **Status:** Accepted
- **Context:** Separate admin app increases deploy and auth surface for little gain at this scale.
- **Decision:** `/admin/**` routes in the same Angular app, protected by auth guard.
- **Consequences:** Careful route/lazy-loading isolation; no public exposure of admin modules in default nav.

### ADR-005: Browser never talks to Neo4j

- **Status:** Accepted
- **Context:** Exposing Neo4j credentials or Cypher from the client is an unacceptable risk.
- **Decision:** Strict gateway — graph UI calls only `GET /api/v1/graph/workspace`.
- **Consequences:** Backend owns metrics (centrality, Leiden) as pre-computed attributes.

### ADR-006: Zoneless Angular + Signals

- **Status:** Accepted
- **Context:** Portfolio UX and Core Web Vitals (especially INP) benefit from removing Zone.js overhead.
- **Decision:** Zoneless change detection; Signals as primary state.
- **Consequences:** Libraries that assume Zone.js need explicit integration testing.

### ADR-007: Edge vision stays on-device

- **Status:** Accepted
- **Context:** Privacy and demo value of client-side ML.
- **Decision:** YOLOv8 ONNX in Web Worker; WebGPU with WASM SIMD fallback; adaptive frame dropping.
- **Consequences:** Requires COOP/COEP headers for SharedArrayBuffer; model assets via LFS/CDN.
