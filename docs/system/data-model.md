# AI_Portfolio — Data Model

Polyglot persistence: **PostgreSQL** (source of truth), **Neo4j** (derived knowledge graph), **Redis** (ephemeral cache / rate limits).

## Entity relationship (PostgreSQL)

```mermaid
erDiagram
  users ||--o{ sync_logs : audits
  users ||--o{ media_assets : uploads
  projects ||--o{ project_skills : tagged
  skills ||--o{ project_skills : tagged
  projects ||--o{ artifacts : has
  projects ||--o{ sync_logs : syncs

  users {
    uuid id PK
    string email UK
    string password_hash
    string role
    jsonb face_embedding
    timestamptz face_enrolled_at
    timestamptz created_at
    timestamptz updated_at
  }

  projects {
    uuid id PK
    string slug UK
    string title
    text summary
    text problem_context
    text role_scope
    jsonb quantified_results
    text methodology
    text lessons_learned
    string cover_image_url
    string preview_video_url
    string category
    string client
    string period
    jsonb gallery
    boolean featured
    int featured_rank
    boolean published
    string neo4j_sync_status
    text sync_error
    timestamptz published_at
    timestamptz created_at
    timestamptz updated_at
  }

  skills {
    uuid id PK
    string name
    string slug UK
    string category
    timestamptz created_at
  }

  project_skills {
    uuid project_id FK
    uuid skill_id FK
  }

  artifacts {
    uuid id PK
    uuid project_id FK
    string title
    string kind
    string url
    text alt_text
    text caption
    int sort_order
  }

  media_assets {
    uuid id PK
    string filename
    string stored_name UK
    string mime_type
    int size_bytes
    string url_path
    text alt_text
    uuid uploaded_by FK
    timestamptz created_at
  }

  profile_settings {
    uuid id PK
    string key UK
    jsonb payload
    timestamptz updated_at
  }

  sync_logs {
    uuid id PK
    uuid project_id FK
    uuid triggered_by FK
    string status
    text message
    timestamptz started_at
    timestamptz finished_at
  }
```

### Table notes

| Table | Notes |
|---|---|
| `users` | Admin CMS accounts; `role` initially `admin`; optional `face_embedding` JSONB for Face Login |
| `projects` | Six-Beat fields; `quantified_results` is JSON array of `{label, value, unit?}`; optional `i18n` JSONB (`th.*` display overlays) |
| `projects.cover_image_url` | Optional public path/URL for home featured + admin list thumbs; seed fills `/assets/architecture-*.svg` when empty or still an `/assets/` path |
| `projects.preview_video_url` | Optional muted hover loop on home featured cards (`/assets/previews/*.webm` or `/media/...`) |
| `projects.category` / `client` / `period` | Work-index browse metadata; indexed on `category` |
| `projects.gallery` | JSONB array of `{url, altText?, caption?}` for `/work` slideshow (falls back to cover when empty) |
| `projects.featured` / `featured_rank` | Home featured gate; public `?featured=true` returns at most 5 ordered by rank |
| `projects.neo4j_sync_status` | Enum: `PENDING` \| `SYNCED` \| `FAILED` |
| `artifacts` | Evidence beat; `kind` ∈ `image`, `diagram`, `code`, `link`; `url` may be `/media/...` or external |
| `media_assets` | Uploaded files metadata; `url_path` like `/media/{uuid}.webp`; reusable across evidence/covers/gallery/avatar |
| `profile_settings` | Singleton CMS profile (`key=default`); JSON payload matches public `ProfilePayload` (incl. `avatarUrl`, `resumeUrl`, `availability`, `yearsExperience`, `languages`, experience optional `logoUrl`, certifications as `{title,evidenceUrl}`, education optional `evidenceUrl`, optional `i18n` with `th.languages`) |
| `project_skills` | Many-to-many join |
| `sync_logs` | Audit trail for BackgroundTasks sync attempts |
| `chat_feedback` | Thumbs; downs feed retrieval reweight (ADR-012) |

### Sync state machine

```mermaid
stateDiagram-v2
  [*] --> PENDING: Admin create/update/retry
  PENDING --> SYNCED: BackgroundTasks success
  PENDING --> FAILED: BackgroundTasks error
  FAILED --> PENDING: Admin retry
  SYNCED --> PENDING: Admin update
```

Eventual consistency without Kafka: PostgreSQL commit is authoritative; Neo4j updates asynchronously via BackgroundTasks (lean stand-in for an outbox — see ADR-003). Failures surface as `FAILED` + Retry rather than a broker dead-letter queue.

---

## Neo4j graph schema (derived)

Authoritative content always originates in PostgreSQL. Neo4j holds embeddings, relationships, and **pre-computed** layout metrics.

### Node labels

| Label | Key properties | Indexes / usage |
|---|---|---|
| `Person` | `id`, `name`, `headline`, `about`, `experience`, `education`, `certifications`, `contextText` (incl. languages from CMS) | Portfolio person singleton (`portfolio-person`); career Q&A grounding |
| `Skill` | `id`, `name`, `slug`, `category`, `embedding`, `embeddingProvider`, `embeddingDim`, `degreeCentrality`, `leidenCommunity`, `layoutX`, `layoutY` | Dense retrieve (vector index) + workspace |
| `Project` | `id`, `slug`, `title`, `summary`, `methodology`, `problemContext`, `roleScope`, `lessonsLearned`, `quantifiedText`, `contextText`, `embedding`, `embeddingProvider`, `embeddingDim`, `degreeCentrality`, `leidenCommunity`, `layoutX`, `layoutY` | Dense retrieve + GraphRAG grounding (Six-Beat packed into `contextText`) |
| `Technology` | `id`, `name`, `slug`, `degreeCentrality`, `leidenCommunity`, `layoutX`, `layoutY` | Extracted from methodology/Six-Beat text on sync |

### Relationship types

```cypher
(:Person)-[:HAS_SKILL]->(:Skill)
(:Skill)-[:APPLIED_IN]->(:Project)
(:Project)-[:USES_TECH]->(:Technology)
```

### Embeddings

- Provider: `EMBEDDING_PROVIDER` = `auto` | `google` | `local`
- **Google:** `gemini-embedding-001` (768-d) when `GOOGLE_API_KEY` is set (`auto`/`google`)
- **Local fallback:** hashing-trick 64-d (`app.services.embeddings.local`)
- Stored on `Project` and `Skill` nodes as `embedding` lists plus `embeddingProvider` / `embeddingDim`
- Neo4j vector indexes: `project_embedding`, `skill_embedding` on `embedding` (dimensions follow active provider; recreated on mismatch or unparseable options). Dense ANN queries those two indexes in parallel.
- Neo4j full-text index: `portfolio_text` on Project, Skill, Technology, and Person text properties (English CMS). Sparse retrieve uses it; CONTAINS remains the fallback. No Thai tokenizer.
- Startup marks projects `PENDING` when Neo4j `embeddingDim` mismatches the active provider or `contextText` lacks densify marker `Grounding: v2`
- Re-sync projects after switching providers so dense retrieve stays consistent (restart API or Admin Retry)

### Pre-computed metrics (written on sync)

| Property | Algorithm (implementation) | Consumer |
|---|---|---|
| `degreeCentrality` | NetworkX degree centrality | Node size in graph workspace |
| `leidenCommunity` | **Leiden** (`igraph` + `leidenalg`); Louvain only if packages missing | Node color communities |
| `layoutX` / `layoutY` | NetworkX `forceatlas2_layout` (FA2; spring/circular fallback) | Node `x`/`y` in workspace JSON |

Frontend must **not** recompute centrality/communities; it maps size/color/`x`/`y` from `GET /api/v1/graph/workspace`. The `/graph` page uses **ECharts 2D** (`type: 'graph'`): first paint is a static layout of wide-normalized server coords; **Lengthen edges** is a user-triggered force burst; Project `slug` → `/work/{slug}` on click.

### Hybrid retrieval

1. **Dense:** Neo4j `db.index.vector.queryNodes` (ANN); scan+cosine fallback if indexes unavailable
2. **Sparse:** keyword / full-text style Cypher matches (Project Six-Beat fields + Person `experience` / `contextText`)
3. **Graph:** multi-hop along `HAS_SKILL` / `APPLIED_IN` / `USES_TECH`

Results fused with **Weighted Reciprocal Rank Fusion (WRRF)** (default fused top-k **8**). Project hits use densified `contextText` (Browse meta + Six-Beat + Evidence/Gallery + Skills line + `Grounding: v2`) — not `coalesce(summary, methodology)` alone. A `Person` profile hit is prepended when available for career questions.

On each successful project write (`app.services.sync.project_sync` → `upsert_project_graph`):

1. Upsert `(:Project {id})` with Six-Beat + quantified props + packed `contextText` + embedding
2. Upsert linked `(:Skill)` nodes; recreate `[:APPLIED_IN]` edges
3. Upsert `(:Technology)` extracted from text; recreate `[:USES_TECH]`
4. Upsert portfolio `(:Person)` from `ProfileSettings` (headline / summary / experience → `contextText`) and `[:HAS_SKILL]` edges
5. Recompute `degreeCentrality` and **Leiden** → `leidenCommunity`
6. Set `projects.neo4j_sync_status = SYNCED` (or `FAILED` + `sync_error` + `sync_logs` row)

Admin `PUT /admin/profile` also upserts the Person node via `upsert_person_profile`. API startup re-syncs **PENDING/FAILED** only (full published re-embed on every restart burns embedding quota). After grounding schema upgrades, Admin Retry or project save refreshes Neo4j props.

Evidence artifact titles/captions are packed into Project `contextText` on sync (with Six-Beat + quantified).

Delete path: admin delete enqueues Neo4j project subgraph cleanup.

---

## Redis keys (ephemeral)

| Purpose | Key | Value | TTL / retention |
|---|---|---|---|
| Chat rate limit | `ratelimit:chat:{ip}` | integer counter (INCR) | 60s window |
| Semantic cache | `semcache:chat:entries`, `semcache:chat:index` | Redis list of JSON `{question, answer, sources, embedding, locale, provider}` plus a hash (locale + provider + question) pointing at the same JSON | max 100 entries; key TTL 24h; exact hash hit or cosine ≥ 0.92 with locale+provider match; both keys flushed after project sync and Admin profile save; in-process singleflight coalesces identical in-flight Asks |
| Feedback penalties | `feedback:penalties` | hash `sourceId → penalty weight` (from down votes) | refreshed by admin apply |

Rate limiter: **fixed-window counter** (`INCR` + 60s `EXPIRE`) — allow if `count <= CHAT_RATE_LIMIT_PER_MINUTE` (default 5). STT uses `ratelimit:stt:{ip}` (default 10).

Semantic cache hit: best cosine similarity of query embedding vs entry embeddings **≥ `SEMANTIC_CACHE_SIMILARITY_THRESHOLD`** (default **0.92**).

---

## Test & improve

Master index: [testing.md](../ops/testing.md)

### Must-pass smoke

| Case | Script / check | Pass when |
|---|---|---|
| Sync statuses | `verify_admin_sync.py` | Listed projects use PENDING / SYNCED / FAILED only |
| Graph metrics | `verify_graph.py` | Nodes expose `degreeCentrality` and `leidenCommunity` (retries while startup sync finishes) |
| Redis chat key | `verify_chat.py` / `verify_redis_limit.py` | 429 after window exceeded |

### Manual checklist

- [ ] Create/update project → PENDING → SYNCED (or FAILED + sync_error)
- [ ] Retry from FAILED returns to PENDING then SYNCED
- [ ] Delete removes project from graph workspace after refresh
- [ ] Upload media → row + file on volume; delete blocked while referenced

### Improve backlog

| Pri | Item | Done when |
|---|---|---|
| P1 | Sync log UI depth | Done — edit page always shows logs + refresh; CMS list links to Edit / logs |
| P2 | Real vector index / embeddings | Done — Google/local embeddings + Neo4j vector indexes (`queryNodes`) |
| P2 | True Leiden | Done — `leidenalg` Leiden; Louvain fallback only if import fails |
| P2 | Media + profile tables | Done — `media_assets`, `profile_settings`, `cover_image_url`, `preview_video_url` |
| P2 | Work index browse fields | Done — `category` / `client` / `period` / `gallery` + `/projects/facets`; profile `avatarUrl` in JSONB |
| P2 | Schema/contract drift guards | Done — `verify_schema.py` + `verify_contract.py` in `verify_all` |
