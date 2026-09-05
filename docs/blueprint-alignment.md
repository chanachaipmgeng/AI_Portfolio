# Blueprint alignment (vision doc vs shipped)

Reference narrative: the AI-Powered Personal Portfolio architecture write-up (Six-Beat, GraphRAG, graph workspace, edge YOLO, polyglot CMS). That document is a **vision / interview narrative**, not a gap list for this repo.

## Verdict

Ship what you have. Do **not** chase Kafka/Outbox/CDC, a separate vector DB, or Genkit-as-the-RAG-core. Those are intentionally out of v1. Optional polish from the narrative (citation previews) is enough.

## Already shipped (matches or exceeds the doc)

| Blueprint claim | In this repo |
|---|---|
| Six-Beat + semantic HTML / JSON-LD | Case studies + SEO JSON-LD |
| GraphRAG dense + sparse + graph + WRRF | `hybrid.py` + Neo4j vector indexes |
| SSE chat + Signals | `/chat` fetch stream |
| sigma + ForceAtlas2 + centrality + Leiden | Graph workspace |
| YOLOv8 ONNX WebGPU→WASM + worker toggle | Vision playground |
| Postgres SoT + Neo4j derived | ADR-002 |

## Intentionally better than the doc

| Doc proposal | Shipped choice | Why |
|---|---|---|
| Transactional Outbox + Debezium/Kafka | BackgroundTasks + status + Retry (ADR-003) | Portfolio scale; same eventual-consistency story with far less ops |
| Genkit as embed/RAG hub | Gemini HTTP + grounded fallback | Direct SSE, rate limit, and semantic cache control |
| Generic “vector search” | Neo4j `queryNodes` + scan fallback | Measurable via `verify_vector_index` |

Also ahead of the doc: Redis rate limit, semantic cache, Nginx hardening, CI + Playwright.

## Skipped on purpose

- Chat feedback → MLOps loop (no consumer)
- SharedArrayBuffer / OffscreenCanvas ultra path (ImageBitmap + COOP/COEP is enough)
- `rxResource` rewrite (Signals + fetch already cover chat)

## Polish taken from the doc

- Citation hover/focus preview on chat sources (`snippet` in SSE payloads)

Use this page in interviews to explain **why** BackgroundTasks beat a full outbox stack — that critical-thinking story is what the blueprint’s conclusion actually rewards.
