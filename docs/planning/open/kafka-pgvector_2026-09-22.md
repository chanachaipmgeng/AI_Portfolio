# Kafka + pgvector dual-run (Epic 5)

**Status:** Partial — flags + stubs  
**Updated:** 2026-09-22

## Shipped

- Settings: `KAFKA_ENABLED`, `KAFKA_BOOTSTRAP_SERVERS`, `DENSE_BACKEND=neo4j|pgvector`
- `kafka_bus.publish_project_upserted` after successful Neo4j sync
- Compose `kafka` service under profile `kafka`
- Postgres image `pgvector/pgvector:pg16`; patches for `vector` extension + `projects.embedding`
- `pgvector_dense.py` stub with Neo4j fallback

## Open

- Populate `projects.embedding` on sync when `DENSE_BACKEND=pgvector`
- Long-lived Kafka producer; consumer for audit/replay
- Migration playbook off Neo4j ANN
