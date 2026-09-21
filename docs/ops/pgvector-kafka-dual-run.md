# pgvector + Kafka dual-run playbook

Optional paths behind flags. **Default demo remains Neo4j vector ANN + BackgroundTasks sync** (ADR-008 / ADR-003). Do not flip production without an explicit cutover decision.

## pgvector dense retrieve

1. Compose already uses `pgvector/pgvector:pg16`. Startup patches add `vector` extension, `projects.embedding vector(768)`, and HNSW index.
2. Set API env:
   ```bash
   DENSE_BACKEND=pgvector
   # Prefer Google 768-d embeddings — local 64-d is refused for the column
   EMBEDDING_PROVIDER=google   # or auto with GOOGLE_API_KEY
   ```
3. Rebuild/restart API, then **Admin → Retry sync** (or edit-save) each published project so embeddings are written.
4. Ask with `DENSE_BACKEND=pgvector`: hybrid tries pgvector first; empty/errors fall back to Neo4j.
5. Verify:
   ```sql
   SELECT slug, embedding IS NOT NULL AS has_vec FROM projects WHERE published;
   ```
6. Roll back: set `DENSE_BACKEND=neo4j` and restart (column/index can remain).

## Kafka publish + audit

1. Start broker: `docker compose --profile kafka up -d kafka`
2. Set API env: `KAFKA_ENABLED=1`, `KAFKA_BOOTSTRAP_SERVERS=kafka:9092` (Compose data network).
3. Restart API — lifespan starts a long-lived producer and an audit consumer (`group_id=ai-portfolio-api-audit`).
4. Topics (auto-create): `ai-portfolio.project.upserted`, `ai-portfolio.project.deleted`.
5. Audit mirror: Redis list `kafka:audit:project` (trimmed to 200).
6. Roll back: `KAFKA_ENABLED=0` — BackgroundTasks sync is unchanged.

## What this is not

- Not Debezium / outbox CDC.
- Not a replacement for Neo4j graph workspace or Cypher multi-hop.
- Not Genkit-as-RAG-core (see Epic 6 stub).
