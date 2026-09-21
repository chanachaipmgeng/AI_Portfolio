# Kafka + pgvector dual-run (Epic 5)

**Status:** Shipped (flagged) — store on sync + long-lived Kafka + playbook  
**Updated:** 2026-09-22

## Shipped

- Settings: `KAFKA_ENABLED`, `KAFKA_BOOTSTRAP_SERVERS`, `DENSE_BACKEND=neo4j|pgvector`
- Sync: when `DENSE_BACKEND=pgvector`, write 768-d `projects.embedding` after Neo4j upsert (skips local 64-d)
- HNSW index `ix_projects_embedding_hnsw` (patches + Alembic `0003`)
- `pgvector_dense_retrieve` with Neo4j fallback when empty/errors
- Kafka: long-lived producer (lifespan), upsert + delete topics, audit consumer → Redis `kafka:audit:project`
- Compose `kafka` profile; Postgres `pgvector/pgvector:pg16`
- Playbook: [docs/ops/pgvector-kafka-dual-run.md](../../ops/pgvector-kafka-dual-run.md)

## Open (later / ask-first)

- Production cutover off Neo4j ANN (default stays Neo4j)
- Debezium / transactional outbox
