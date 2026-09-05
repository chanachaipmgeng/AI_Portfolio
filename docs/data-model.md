# AI_Portfolio — Data Model

Polyglot persistence: **PostgreSQL** (source of truth), **Neo4j** (derived knowledge graph), **Redis** (ephemeral cache / rate limits).

## Entity relationship (PostgreSQL)

```mermaid
erDiagram
  users ||--o{ sync_logs : audits
  projects ||--o{ project_skills : tagged
  skills ||--o{ project_skills : tagged
  projects ||--o{ artifacts : has
  projects ||--o{ sync_logs : syncs

  users {
    uuid id PK
    string email UK
    string password_hash
    string role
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
| `users` | Admin CMS accounts; `role` initially `admin` |
| `projects` | Six-Beat fields; `quantified_results` is JSON array of `{label, value, unit?}` |
| `projects.neo4j_sync_status` | Enum: `PENDING` \| `SYNCED` \| `FAILED` |
| `artifacts` | Evidence beat; `kind` ∈ `image`, `diagram`, `code`, `link` |
| `project_skills` | Many-to-many join |
| `sync_logs` | Audit trail for BackgroundTasks sync attempts |

### Sync state machine

```mermaid
stateDiagram-v2
  [*] --> PENDING: Admin create/update/retry
  PENDING --> SYNCED: BackgroundTasks success
  PENDING --> FAILED: BackgroundTasks error
  FAILED --> PENDING: Admin retry
  SYNCED --> PENDING: Admin update
```

---

## Neo4j graph schema (derived)

Authoritative content always originates in PostgreSQL. Neo4j holds embeddings, relationships, and **pre-computed** layout metrics.

### Node labels

| Label | Key properties | Indexes |
|---|---|---|
| `Person` | `id`, `name` | unique `id` |
| `Skill` | `id`, `name`, `slug`, `category`, `embedding`, `degreeCentrality`, `leidenCommunity` | unique `id`; full-text; vector |
| `Project` | `id`, `slug`, `title`, `summary`, `embedding`, `degreeCentrality`, `leidenCommunity` | unique `id`; full-text; vector |
| `Technology` | `id`, `name`, `slug` | unique `id` |

### Relationship types

```cypher
(:Person)-[:HAS_SKILL]->(:Skill)
(:Skill)-[:APPLIED_IN]->(:Project)
(:Project)-[:USES_TECH]->(:Technology)
```

### Example pattern

```cypher
MATCH (p:Person {id: $personId})-[:HAS_SKILL]->(s:Skill)-[:APPLIED_IN]->(proj:Project)
OPTIONAL MATCH (proj)-[:USES_TECH]->(t:Technology)
RETURN p, s, proj, t
```

### Pre-computed metrics (written on sync)

| Property | Algorithm | Consumer |
|---|---|---|
| `degreeCentrality` | Degree centrality | Node size in graph workspace |
| `leidenCommunity` | Leiden community detection | Node color communities |

Frontend must **not** recompute these; it only maps size/color from attributes returned by `GET /api/v1/graph/workspace`.

### Hybrid retrieval indexes

1. **Dense:** vector index on `Project.embedding` and `Skill.embedding`
2. **Sparse:** full-text index on project title/summary/methodology and skill name
3. **Graph:** Cypher multi-hop along `HAS_SKILL` / `APPLIED_IN` / `USES_TECH`

Results are fused with **Weighted Reciprocal Rank Fusion (WRRF)** before LLM generation.

---

## Redis keys (ephemeral)

| Purpose | Key pattern | Value | TTL |
|---|---|---|---|
| Chat rate limit | `ratelimit:chat:{ip}` | token-bucket state | ~60s window |
| Semantic cache | `semcache:chat:{hash}` | `{embedding, answer}` | configurable (e.g. 24h) |

Semantic cache hit rule: cosine similarity of query embedding vs stored embedding **≥ 0.92** → return cached answer without calling Gemini.

---

## Mapping PG → Neo4j (sync job)

On each successful project write:

1. Upsert `(:Project {id})` with text fields + new embedding
2. Upsert linked `(:Skill)` nodes; recreate `[:APPLIED_IN]` edges
3. Upsert `(:Technology)` from methodology/tech tags; recreate `[:USES_TECH]`
4. Ensure portfolio `(:Person)` and `[:HAS_SKILL]` edges exist
5. Recompute `degreeCentrality` and `leidenCommunity` for affected subgraph (or full graph at small scale)
6. Set `projects.neo4j_sync_status = SYNCED` (or `FAILED` + `sync_error` + `sync_logs` row)
