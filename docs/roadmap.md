# AI_Portfolio — Implementation Roadmap

Seven phases aligned with the architecture blueprint. Complete each phase’s exit criteria before starting the next unless noted as parallelizable.

```mermaid
flowchart LR
  p1[1_Foundation]
  p2[2_PublicPortfolio]
  p3[3_CMS_Sync]
  p4[4_GraphWorkspace]
  p5[5_GraphRAG]
  p6[6_Vision]
  p7[7_Hardening]
  p1 --> p2
  p1 --> p3
  p3 --> p4
  p3 --> p5
  p2 --> p7
  p4 --> p7
  p5 --> p7
  p6 --> p7
  p1 --> p6
```

---

## Phase 1 — Foundation

**Goal:** Runnable monorepo skeleton with contracts, Postgres schema, and admin auth.

| Deliverable | Detail |
|---|---|
| Repo layout | Folders per [architecture.md](./architecture.md) |
| OpenAPI | [contracts/openapi.yaml](../contracts/openapi.yaml) as API source of truth |
| Docker Compose | `api`, `postgres`, `redis`, `neo4j`, `nginx` (web stub OK) |
| PostgreSQL models | `users`, `projects`, `skills`, `project_skills`, `artifacts`, `sync_logs` |
| Admin auth | `POST /admin/auth/login` + JWT bearer |
| Health | `GET /health` |

**Exit criteria**

- Compose brings up dependencies; health reports DB connectivity
- Admin can obtain a token against a seed user
- No public UI polish required yet

---

## Phase 2 — Public portfolio

**Goal:** AI-optimized frontend for screening (human + scrapers).

| Deliverable | Detail |
|---|---|
| Angular zoneless | Signals; Tailwind |
| Routes | `/`, `/work/:slug` |
| Six-Beat pages | Semantic HTML + microformats |
| JSON-LD | `Person`, `ProfilePage`, `SoftwareSourceCode` |
| Public API | `GET /projects`, `GET /projects/{slug}` |

**Exit criteria**

- Case study renders all six beats with quantified results above the fold
- View-source / Lighthouse shows JSON-LD and solid Core Web Vitals baseline

---

## Phase 3 — CMS + Neo4j sync

**Goal:** Content operations with lean event-driven graph sync.

| Deliverable | Detail |
|---|---|
| Admin UI | `/admin/**` CRUD for projects & skills |
| Write path | PG transaction → `neo4j_sync_status = PENDING` |
| BackgroundTasks | Embeddings, Neo4j upsert, centrality + Leiden |
| Retry | `POST /admin/sync/{projectId}/retry` + sync logs UI |

**Exit criteria**

- Create/update project ends in `SYNCED` (or visible `FAILED` with retry)
- Neo4j contains expected nodes/edges for a sample project

---

## Phase 4 — Graph workspace

**Goal:** Interactive knowledge graph without client-side Neo4j access.

| Deliverable | Detail |
|---|---|
| API | `GET /graph/workspace` with size/color from pre-computed metrics |
| UI | `/graph` with sigma.js + graphology + ForceAtlas2 / WebGL |

**Exit criteria**

- Graph renders at interactive FPS for portfolio-scale node counts
- Network tab shows only FastAPI calls (no Neo4j bolt from browser)

---

## Phase 5 — GraphRAG chat

**Goal:** Contextual Q&A with cost controls.

| Deliverable | Detail |
|---|---|
| Hybrid search | Dense + sparse + Cypher → WRRF |
| Streaming | `POST /chat/stream` SSE; Nginx buffering disabled |
| Redis | Token bucket **5/min/IP**; semantic cache **≥ 0.92** |
| UI | `/chat` token-by-token display |

**Exit criteria**

- Multi-hop questions return grounded answers with streaming UX
- Rate limit returns 429; repeated near-duplicate questions hit cache

---

## Phase 6 — Edge vision playground

**Goal:** Client-side YOLOv8 demo with non-blocking UI.

| Deliverable | Detail |
|---|---|
| Worker | `yolo.worker.ts`; ONNX WebGPU → WASM SIMD fallback |
| Adaptive drop | No new frame until worker free |
| Concurrency switch | Main-thread vs worker comparison toggle |
| Headers | COOP/COEP for SharedArrayBuffer |

**Exit criteria**

- Detection runs without uploading frames
- Worker mode stays smooth; main-thread mode visibly janks (demo intent)

*Note:* Can start after Phase 1 in parallel with Phases 2–5 (mostly frontend + Nginx headers).

---

## Phase 7 — Hardening & production

**Goal:** Production-ready deploy posture.

| Deliverable | Detail |
|---|---|
| Nginx | COOP/COEP, `limit_req_zone`, static cache, SSE no-buffer |
| Network isolation | DB/Redis/Neo4j private; only `api` reaches them |
| Compose prod | `docker-compose.prod.yml` |
| Observability | Structured logs; basic error reporting on sync/chat |
| CWV pass | Tune INP/LCP on portfolio routes |

**Exit criteria**

- Full stack runs behind Nginx with headers verified
- Chat and vision paths survive abuse/rate-limit checks
- Documented `.env.example` and runbook notes in docs ([runbook.md](./runbook.md))

**Status:** Implemented — security headers snippet, multi-zone rate limits, prod compose overlay, structured logs / request IDs, CWV font & motion tuning, `scripts/verify_hardening.py`.

---

## Suggested sequencing for a solo builder

1. Phase 1 → Phase 2 (visible portfolio early)
2. Phase 3 (unlocks graph + chat data)
3. Phase 4 and Phase 5 (can overlap once sync is stable)
4. Phase 6 anytime after Phase 1
5. Phase 7 continuously, finalize last

## Out of scope for v1

- Kafka / Debezium CDC
- Separate admin SPA
- Direct browser → Neo4j
- Multi-tenant CMS
