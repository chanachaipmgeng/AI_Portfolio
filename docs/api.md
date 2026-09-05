# API reference

Base path: **`/api/v1`** (behind Nginx). Contract file: [`contracts/openapi.yaml`](../contracts/openapi.yaml).

When `APP_ENV=production`, interactive `/docs` and `/openapi.json` are disabled; use the YAML contract instead.

All responses include **`X-Request-ID`** (generated if the client does not send one).

---

## Public

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Liveness + dependency probes (Postgres / Redis / Neo4j) |
| `GET` | `/projects` | Published projects (`limit`, `offset`) |
| `GET` | `/projects/{slug}` | Six-Beat case study detail |
| `GET` | `/graph/workspace` | Pre-computed nodes/edges for WebGL graph |
| `POST` | `/chat/stream` | GraphRAG answer as SSE |

### Chat SSE (`POST /chat/stream`)

Request body:

```json
{ "question": "How do you sync PostgreSQL to Neo4j?" }
```

Event payload shapes (`data: {...}`):

| `type` | Fields | Meaning |
|---|---|---|
| `meta` | `cached`, `sources`, optional `score` | Stream start / cache hit |
| `token` | `text` | Incremental answer chunk |
| `done` | `answer`, `cached`, `sources` | Final answer |
| `error` | `message`, `detail` | Stream failure |

Rate limit: **5 requests / minute / IP** (Redis sliding window + Nginx outer shield).  
HTTP **429** with `Retry-After: 60` and `X-RateLimit-Remaining: 0` when exceeded.  
Successful streams include `X-RateLimit-Remaining`.

Semantic cache: list key `semcache:chat:entries` (max 100, TTL 24h). Hit when cosine similarity of local embeddings ≥ **0.92**.

Without `GOOGLE_API_KEY`, the generator streams a grounded template from retrieved graph hits (no Gemini call).

---

## Admin (JWT bearer)

Obtain token:

```http
POST /api/v1/admin/auth/login
Content-Type: application/json

{ "email": "admin@example.com", "password": "change-me" }
```

Then: `Authorization: Bearer <access_token>`.

| Method | Path | Description |
|---|---|---|
| `POST` | `/admin/auth/login` | Issue JWT |
| `GET` | `/admin/projects` | All projects + sync status |
| `POST` | `/admin/projects` | Create → enqueue Neo4j sync |
| `PUT` | `/admin/projects/{projectId}` | Update → enqueue sync |
| `DELETE` | `/admin/projects/{projectId}` | Delete PG + graph cleanup task |
| `GET` | `/admin/skills` | List skills |
| `POST` | `/admin/skills` | Create skill |
| `POST` | `/admin/sync/{projectId}/retry` | Re-enqueue sync (`202`) |
| `GET` | `/admin/projects/{projectId}/sync-logs` | Sync audit rows |

Nginx applies a tighter limit on login (`auth_limit`).

---

## Graph workspace payload (summary)

```json
{
  "nodes": [
    {
      "id": "...",
      "label": "...",
      "kind": "project|skill|technology|person",
      "degreeCentrality": 0.42,
      "leidenCommunity": 1,
      "size": 18,
      "color": "#..."
    }
  ],
  "edges": [{ "id": "...", "source": "...", "target": "...", "kind": "APPLIED_IN" }]
}
```

`leidenCommunity` is the **UI contract field name**. The sync job currently writes **Louvain** communities into that property (see [data-model.md](./data-model.md)).

---

## Error shape

```json
{
  "detail": "…",
  "request_id": "uuid"
}
```

Validation errors use FastAPI’s 422 `detail` array plus `request_id`.
