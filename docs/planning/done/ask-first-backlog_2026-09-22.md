# Ask-first backlog

**Status:** Closed  
**Created:** 2026-09-21  
**Closed:** 2026-09-22  
**Source:** leftovers after Sprint 0–6 close-out ([improvement-plan_2026-09-20.md](./improvement-plan_2026-09-20.md))

Epics 1–6 shipped behind safe defaults / dual-run flags. Sub-plans archived under `docs/planning/done/`.

| Item | Plan | Notes |
|---|---|---|
| Prometheus `/metrics` | [prometheus-redis-threads_2026-09-22.md](./prometheus-redis-threads_2026-09-22.md) | Shipped — `/metrics` + compose profile `observability` |
| Redis server-side chat threads | [prometheus-redis-threads_2026-09-22.md](./prometheus-redis-threads_2026-09-22.md) | Shipped — Redis API + Ask dock hydrate |
| Hands → chat Speak orb | [hands-expansion_2026-09-22.md](./hands-expansion_2026-09-22.md) | Shipped — pinch/palm (+ canned) via GestureBridge |
| Hands → `/graph` ECharts | [hands-expansion_2026-09-22.md](./hands-expansion_2026-09-22.md) | Shipped — pan / zoom / fit from bridge |
| MediaPipe GestureRecognizer | [hands-expansion_2026-09-22.md](./hands-expansion_2026-09-22.md) | Shipped — `useGestureRecognizer` default on |
| MediaPipe Hands multi-hand | [hands-expansion_2026-09-22.md](./hands-expansion_2026-09-22.md) | `handsNumHands: 2` |
| Streaming TTS / ElevenLabs | [elevenlabs-tts_2026-09-22.md](./elevenlabs-tts_2026-09-22.md) | Shipped — stream endpoint + Redis cache + voice picker |
| Alembic / bilingual CMS | [alembic-bilingual-cms_2026-09-22.md](./alembic-bilingual-cms_2026-09-22.md) | Shipped — Admin TH overlay + Alembic `0002` dual-run |
| pgvector / Kafka | [kafka-pgvector_2026-09-22.md](./kafka-pgvector_2026-09-22.md) | Shipped (flagged) — store on sync + long-lived Kafka + playbook |
| Genkit-as-RAG | [genkit-rag_2026-09-22.md](./genkit-rag_2026-09-22.md) | Shipped stub — delegates to raw; Node Genkit ask-first |

## Deferred / later (ask-first)

Do **not** reopen this archive — open a new dated file under `planning/open/` if starting any of:

- Grafana dashboards (Prometheus scrape already shipped)
- Hands: `/vision` UI toggle to pause gesture publish
- ElevenLabs: true byte-stream to the browser (MSE / websocket)
- Full Alembic cutover (drop `schema_patches` after all volumes stamped)
- Production cutover off Neo4j ANN → pgvector; Debezium / outbox
- Node Genkit flows as RAG core (repo hard constraint until explicitly requested)
