# AI_Portfolio — Implementation Roadmap

Eight phases aligned with the architecture blueprint. **Phases 1–8 are complete.**

```mermaid
flowchart LR
  p1[1_Foundation]
  p2[2_PublicPortfolio]
  p3[3_CMS_Sync]
  p4[4_GraphWorkspace]
  p5[5_GraphRAG]
  p6[6_Vision]
  p7[7_Hardening]
  p8[8_FullCMS_Media]
  p1 --> p2
  p1 --> p3
  p3 --> p4
  p3 --> p5
  p2 --> p7
  p4 --> p7
  p5 --> p7
  p6 --> p7
  p1 --> p6
  p3 --> p8
  p7 --> p8
```

| Phase | Status | Highlights |
|---|---|---|
| 1 Foundation | Done | Compose, PG models, JWT admin, health |
| 2 Public portfolio | Done | Zoneless SPA, Six-Beat, JSON-LD, public projects API |
| 3 CMS + Neo4j sync | Done | Admin CRUD, BackgroundTasks sync, retry + logs |
| 4 Graph workspace | Done | `/graph` + `GET /graph/workspace` |
| 5 GraphRAG | Done | Hybrid WRRF, SSE chat, Redis limit + cache |
| 6 Vision | Done | YOLO worker, WebGPU→WASM, frame drop |
| 7 Hardening | Done | Headers, rate zones, prod overlay, CWV, runbook |
| 8 Full CMS + media | Done | Media volume, profile CMS, skills CRUD, admin hub |

---

## Phase 1 — Foundation

**Goal:** Runnable monorepo skeleton with contracts, Postgres schema, and admin auth.

| Deliverable | Detail |
|---|---|
| Repo layout | Folders per [architecture.md](./architecture.md) |
| OpenAPI | [contracts/openapi.yaml](../contracts/openapi.yaml) |
| Docker Compose | `api`, `web`, `postgres`, `redis`, `neo4j`, `nginx` |
| PostgreSQL models | `users`, `projects`, `skills`, `project_skills`, `artifacts`, `sync_logs` |
| Admin auth | `POST /admin/auth/login` + optional face-login + JWT bearer |
| Health | `GET /health` |

**Exit criteria:** Compose healthy; admin can obtain a token.

---

## Phase 2 — Public portfolio

**Goal:** AI-optimized frontend for screening (human + scrapers).

| Deliverable | Detail |
|---|---|
| Angular zoneless | Signals; Tailwind; Fraunces + Sora |
| Routes | `/`, `/work/:slug` |
| Six-Beat pages | Semantic HTML |
| JSON-LD | `Person`, `ProfilePage`, `SoftwareSourceCode` |
| Public API | `GET /projects`, `GET /projects/{slug}` |

**Exit criteria:** Featured case study renders six beats with quantified results.

---

## Phase 3 — CMS + Neo4j sync

**Goal:** Content operations with lean event-driven graph sync.

| Deliverable | Detail |
|---|---|
| Admin UI | `/admin/**` CRUD |
| Write path | PG → `neo4j_sync_status = PENDING` |
| BackgroundTasks | Embeddings, Neo4j upsert, centrality + Leiden + layoutX/Y |
| Retry | `POST /admin/sync/{projectId}/retry` + sync logs |

**Exit criteria:** Create/update ends in `SYNCED` (or visible `FAILED` with retry).

---

## Phase 4 — Graph workspace

**Goal:** Interactive knowledge graph without client-side Neo4j access.

| Deliverable | Detail |
|---|---|
| API | `GET /graph/workspace` |
| UI | `/graph` — ECharts 2D; wide server layout + lengthen-edges force + pre-computed metrics |

**Exit criteria:** Interactive FPS; no Bolt from browser.

---

## Phase 5 — GraphRAG chat

**Goal:** Contextual Q&A with cost controls.

| Deliverable | Detail |
|---|---|
| Hybrid search | Dense + sparse + Cypher → WRRF |
| Streaming | `POST /chat/stream` SSE |
| Redis | 5/min/IP; semantic cache ≥ 0.92 |
| UI | `/chat` |

**Exit criteria:** Grounded streaming answers; 429 on abuse; near-dupes hit cache.

---

## Phase 6 — Edge vision playground

**Goal:** Client-side YOLOv8 demo with non-blocking UI.

| Deliverable | Detail |
|---|---|
| Worker | `yolo.worker.ts`; WebGPU → WASM |
| Adaptive drop | No new frame until worker free |
| Concurrency switch | Main-thread vs worker |
| Headers | COOP/COEP |

**Exit criteria:** Detection without uploading frames; worker mode stays smooth.

---

## Phase 7 — Hardening & production

**Goal:** Production-ready deploy posture.

| Deliverable | Detail |
|---|---|
| Nginx | Headers, multi-zone `limit_req`, cache, SSE |
| Network isolation | DB/Redis/Neo4j private |
| Compose prod | `docker-compose.prod.yml` |
| Observability | JSON logs, `X-Request-ID`, sync/chat error events |
| CWV | Font loading, hero priority, reduced motion |
| Docs | [runbook.md](./runbook.md), [security.md](./security.md), verify scripts |

**Exit criteria:** Headers verified; chat rate-limit checks pass; secrets documented in `.env.example`.

---

## Phase 8 — Full CMS + image attachments

**Goal:** Operate portfolio content end-to-end without hardcoding profile or evidence URLs.

| Deliverable | Detail |
|---|---|
| Schema | `cover_image_url`, `media_assets`, `profile_settings` |
| Upload API | `POST/GET/DELETE /admin/media`; volume `media_data`; Nginx `/media/` |
| Skills | `PUT` / `DELETE` (409 if still linked to projects) |
| Profile | Public `GET /profile`; admin `GET`/`PUT /admin/profile`; seeded from LinkedIn-derived payload |
| Admin UI | Hub + projects/skills/media/profile; cover + evidence upload + reorder |
| Public | Home/SEO use profile API + `coverImageUrl` |
| E2E | Playwright `admin-media` upload fixture |

**Exit criteria:** Login → upload PNG → appears in media library and can attach as evidence; profile edits survive restart.

---

## Post–Phase-8 polish (shipped)

Not new numbered phases — polish on top of the Phase 1–8 stack (`c18d297` and prior).

| Wave | Status | Highlights |
|---|---|---|
| Blueprint gaps | Done | Featured projects gate, chat feedback store, admin sync poll |
| Micro-interactions | Done | Chat Voice (Gemini STT → auto-Ask), graph Lengthen-edges + Project→case study, FPS sparkline, home high-contrast |
| Chat perceived latency | Done | Early SSE `status`, parallel WRRF channels, single query embed, chip/Voice auto-Ask |
| Deferred wow | Done | Pose overlay, SAB ring, Speak TTS, server FA2, hover `preview_video_url`, feedback→Redis soft-reweight |
| Bilingual EN/TH | Done | Public + Admin chrome + chat `locale` (ADR-013); CMS body English; lite `profile.i18n.th` |
| Rich GraphRAG grounding | Done | Densified `contextText` (Browse/Skills/Gallery + `Grounding: v2`); Six-Beat + Person profile; Gemini cascade on 429 |
| External case-study intake | Done | `docs/case-study-intake.md` + `enrich-case-study` skill; eTicket / IVAP / DGF / mySkill-X / ZeemePlus + self `graph-rag-portfolio-platform` |
| UX + GraphRAG polish | Done | Skeletons, mobile nav, markdown chat, lightbox; multi-turn `history`, SSE `suggestions`, Stop stream, `RETRIEVAL_QUERY` reuse, admin role check, STT rate split, cache invalidate on sync + profile save, vector-index dim health |
| Layout polish | Done | Page-shell tokens, `/work` filter rail, nav IA trim, hide public chrome on `/admin`, case gallery hero, theme `--danger` / vision Details |
| UX Wave 2 | Done | Chat-first home hero + bento hub; case-study TOC, progress, prev/next, shared lightbox; `/work` grid/list + view transitions; mobile drawer + bottom tab bar (replaces Ask FAB ≤719px); Ctrl/Cmd+K palette; toast host; `/chat?q=` auto-ask |
| UX Wave 3 | Done | Scroll-driven rise/grow; chat citation markers, voice waveform, Markdown export; theme System/Light/Dark; graph mini-map, pulse, neighbor sheet + Ask AI; profile sub-nav, timeline badges, radar tooltip; `@defer` + `NgOptimizedImage` |

**Still intentional skips:** full fine-tune MLOps cluster, `rxResource`, GitLab CI, pgvector migration, Genkit, Kafka/Debezium, S3/WYSIWYG, bilingual CMS schema.

---

## Suggested sequencing (historical)

1. Phase 1 → Phase 2  
2. Phase 3 (unlocks graph + chat data)  
3. Phase 4 and Phase 5  
4. Phase 6 anytime after Phase 1  
5. Phase 7 finalize  
6. Phase 8 CMS media / profile  
7. Post–Phase-8 polish (micro + deferred) — done  
8. Bilingual EN/TH public UI + chat locale — done  

## Out of scope for v1 / Phase 8

- Kafka / Debezium CDC (explicitly not a follow-on P2 item — sync stays BackgroundTasks + Retry)
- Separate admin SPA
- Direct browser → Neo4j
- Multi-tenant CMS / multi-admin roles
- Soft-delete / version history
- S3/CDN, image transforms, cropper, WYSIWYG rich text
- Separate hosted vector DB product (v1 uses Neo4j native vector indexes + Google/local embeddings)
- Full model fine-tune / training cluster (feedback apply is soft-reweight only — ADR-012)
