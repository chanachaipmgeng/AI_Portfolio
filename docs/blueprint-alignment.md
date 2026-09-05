# Blueprint alignment (vision docs vs shipped)

Reference narratives:

1. Earlier AI portfolio architecture write-up (Six-Beat, GraphRAG, Outbox/Kafka vision)
2. [Production-Optimized Architecture Blueprint](https://docs.google.com/document/d/193cQEiWkugwcyFmr_FoGH4spSLj1RVWRZGxU7-vDKt4/edit) — semantic cache, frame drop, lean BackgroundTasks, server graph pre-compute

Those documents are **interview / vision narratives**, not gap lists that must be copied literally.

## Verdict

Ship what you have. Close the real gap from the production blueprint (**server-side graph layout**). Do **not** chase pgvector, Genkit-as-RAG-core, RabbitMQ DLQ, or GitLab CI migration.

## Already shipped (matches or exceeds)

| Blueprint claim | In this repo |
|---|---|
| Angular Signals / Zoneless + Tailwind + JSON-LD + Six-Beat | Web app |
| GraphRAG hybrid + SSE + Redis rate limit + semantic cache | Chat + Redis |
| YOLOv8 WebGPU→WASM + worker + frame drop | Vision playground |
| BackgroundTasks eventual consistency | ADR-003 |
| Degree centrality + Leiden on backend | Sync metrics |
| Force-directed layout on backend → JSON | `layoutX`/`layoutY` → workspace `x`/`y` (ADR-010) |
| Citation explainability | Hover/focus snippet previews |
| CI/CD for web + API | GitHub Actions (Compose `verify_all` + Playwright) |
| Full CMS + local media | Admin hub, `media_assets`, profile API, volume `media_data` (ADR-011) |

## Intentionally better / equivalent divergences

| Doc proposal | Shipped choice | Why |
|---|---|---|
| pgvector in PostgreSQL for dense retrieve | Neo4j vector indexes + `queryNodes` (ADR-008) | Graph + vectors in one store; measured by `verify_vector_index` |
| Genkit as Gemini/RAG hub | Gemini HTTP + grounded fallback | Direct SSE, rate limit, and semantic cache control |
| Redis/RabbitMQ DLQ on sync failure | `FAILED` + `sync_logs` + Admin Retry | Same recovery story; no extra broker |
| GitLab CI/CD | GitHub Actions | Same gates; already wired to this remote |
| Kafka / Debezium CDC | Lean BackgroundTasks (ADR-003) | Portfolio scale |

Also ahead of many blueprint drafts: Nginx hardening zones, Playwright flows, COOP/COEP for vision.

## TLS note

Nginx terminates HTTP at the Compose edge for local demo. For public hosts, terminate **TLS at the platform load balancer / reverse proxy** in front of the `nginx` service (or mount certs into Nginx). See [runbook.md](./runbook.md).

## Skipped on purpose

- Chat feedback → **MLOps training loop** (thumbs are store-only; no consumer)
- SharedArrayBuffer / OffscreenCanvas ultra path
- `rxResource` rewrite (Signals + fetch already cover chat)
- Migrating CI to GitLab or embeddings to pgvector
- Literal ForceAtlas2 server port (NetworkX `spring_layout` is ForceAtlas2-class)

## Polish applied

- Citation hover/focus preview on chat sources
- Home landing IA from the R&D Lead UI blueprint (light editorial theme; real stack; Ask AI → `/chat`)
- Featured 3–5 gate (`featured` / `featured_rank`) for recruiter-scan IA
- Chat helpful / not-helpful feedback persisted without pretending MLOps exists
- Admin sync short-poll after save for live PENDING→SYNCED feel
- Micro-interactions: chat Voice (SpeechRecognition + `microphone=(self)`), graph live FA2 drag + Auto-Cluster tween, vision FPS sparkline, home metrics hover + high-contrast toggle

Use this page to explain trade-offs (Neo4j vectors vs pgvector; sync_logs vs RabbitMQ) — that critical-thinking story is what the blueprints reward.
