# Blueprint alignment (vision docs vs shipped)

Reference narratives:

1. Earlier AI portfolio architecture write-up (Six-Beat, GraphRAG, Outbox/Kafka vision)
2. [Production-Optimized Architecture Blueprint](https://docs.google.com/document/d/193cQEiWkugwcyFmr_FoGH4spSLj1RVWRZGxU7-vDKt4/edit) — semantic cache, frame drop, lean BackgroundTasks, server graph pre-compute
3. [Frontend Architecture & Engineering Blueprint](https://docs.google.com/document/d/1rAS6TnkZhDVHP_k1sG70_ZW8_hfD1wUm/edit) — Zoneless, Signals, WebGPU vision, ECharts 2D graph, CWV budgets, Vitest/Playwright

Those documents are **interview / vision narratives**, not gap lists that must be copied literally.

## Verdict

Ship what you have. Close real gaps with measured CWV polish and citation deep-links — not folder renames. Do **not** chase pgvector, Genkit-as-RAG-core, RabbitMQ DLQ, GitLab CI migration, or Karma→Vitest migration.

## Already shipped (matches or exceeds)

| Blueprint claim | In this repo |
|---|---|
| Angular Signals / Zoneless + Tailwind + JSON-LD + Six-Beat | Web app (`provideExperimentalZonelessChangeDetection`) |
| GraphRAG hybrid + SSE (`fetch` + ReadableStream) + Redis | Chat + Redis; early `status` SSE |
| YOLOv8 WebGPU→WASM + worker + frame drop + concurrency switch | `/vision` (YOLO worker \| main; face + Hands main-thread) |
| BackgroundTasks eventual consistency | ADR-003 |
| Degree centrality + Leiden on backend | Sync metrics |
| Force-directed layout on backend → JSON | `layoutX`/`layoutY` → workspace `x`/`y` (ADR-010) |
| Citation explainability | Hover/focus previews + Project → `/work/{slug}` |
| View transitions + component input binding | `app.config.ts` (respects reduced motion) |
| Playwright E2E | `e2e/` (+ Compose `verify_all`) |
| Full CMS + local media | Admin hub, `media_assets`, profile API, volume `media_data` (ADR-011) |
| Initial bundle &lt; 150 KB compressed | ~86–111 KB gzip initial JS+CSS (lab / ng build estimate) |

## Intentionally better / equivalent divergences

| Doc proposal | Shipped choice | Why |
|---|---|---|
| pgvector in PostgreSQL for dense retrieve | Neo4j vector indexes + `queryNodes` (ADR-008) | Graph + vectors in one store; measured by `verify_vector_index` |
| Genkit as Gemini/RAG hub | Gemini HTTP + grounded fallback | Direct SSE, rate limit, and semantic cache control |
| Redis/RabbitMQ DLQ on sync failure | `FAILED` + `sync_logs` + Admin Retry | Same recovery story; no extra broker |
| GitLab CI/CD | GitHub Actions | Same gates; already wired to this remote |
| Kafka / Debezium CDC | Lean BackgroundTasks (ADR-003) | Portfolio scale |
| Feature folders `ai-chat` / `knowledge-graph` / `edge-vision` | `chat` / `graph-workspace` / `vision` | Same boundaries; rename has no user value |
| Vitest unit runner | Karma + Jasmine (Angular default) | Equivalent for portfolio demos; do not migrate for its own sake |

Also ahead of many blueprint drafts: Nginx hardening zones, Playwright flows, COOP/COEP for vision, Gemini STT → GraphRAG Ask.

## TLS note

Nginx terminates HTTP at the Compose edge for local demo. For public hosts, terminate **TLS at the platform load balancer / reverse proxy** in front of the `nginx` service (or mount certs into Nginx). See [runbook.md](../../ops/runbook.md).

## Skipped on purpose

- Full model fine-tuning / training cluster from thumbs (we ship retrieval reweight instead — ADR-012)
- `rxResource` rewrite (Signals + fetch already cover chat)
- Migrating CI to GitLab or embeddings to pgvector
- Vitest migration from Karma
- Browser → Neo4j Bolt

## Polish applied

- Citation hover/focus preview on chat sources (+ case-study link when `slug` present)
- Home landing IA from the R&D Lead UI blueprint (JARVIS blue light/dark theme; real stack; Ask AI → `/chat`)
- Featured 3–5 gate (`featured` / `featured_rank`) for recruiter-scan IA
- Chat helpful / not-helpful feedback → Redis penalties soft-reweight hybrid retrieval (not training)
- Admin sync short-poll after save for live PENDING→SYNCED feel
- Micro-interactions: chat Voice (Gemini STT preferred → auto-Ask GraphRAG) + Speak TTS, graph Lengthen-edges + Project click → case study, vision FPS sparkline, home metrics hover + high-contrast
- Chat perceived latency: early SSE `status`, parallel dense/sparse/graph, single query embedding for cache+dense
- CWV: deferred Noto Thai, hero SVG preload, aspect-ratio shells; documented lab metrics in [frontend.md](../../system/frontend.md)
- Deferred wave: yolov8n-pose skeleton, SAB frame ring, server ForceAtlas2 (`networkx.forceatlas2_layout`), home `preview_video_url` hover clips
- Bilingual EN/TH public chrome + chat `locale` (ADR-013); Admin chrome follows locale; CMS body SoT English with optional `profile.i18n.th`
- Rich GraphRAG grounding: Project Six-Beat + quantified + evidence + Person profile in retrieve context; Gemini tries fallback models on 429/5xx
- UX + chat polish: skeleton loaders, mobile hamburger nav, safe markdown bubbles, evidence lightbox; multi-turn `history`, SSE `suggestions`, Stop streaming, citation highlight; `RETRIEVAL_QUERY` embeds; admin role gate; STT vs chat rate buckets; semantic cache invalidate on sync + profile save; densified `Grounding: v2` context
- Layout polish: shared `.page-shell` tokens, `/work` sticky filter rail, primary nav **Work · Profile · Chat · Graph** (More = Vision · Contact), public chrome hidden on `/admin/**`, case-study gallery/meta hero, theme `--danger` / vision Details on narrow
- UX Wave 2: chat-first home hero + bento hub; case-study TOC / progress / prev-next / lightbox; `/work` grid-list + view transitions; mobile overlay drawer + bottom tab bar (replaces Ask FAB ≤719px); Ctrl/Cmd+K palette; toast host; `/chat?q=` auto-ask
- UX Wave 3: scroll-driven `.sda-rise` / `.sda-grow`; chat `sup.cite` markers, voice waveform, Markdown export; theme System/Light/Dark; graph mini-map, pulse, neighbor sheet + Ask AI; profile `appScrollSpy` sub-nav, timeline badges, radar tooltip; `@defer` + `NgOptimizedImage`

Use this page to explain trade-offs (Neo4j vectors vs pgvector; sync_logs vs RabbitMQ; reweight vs fine-tune; Karma vs Vitest) — that critical-thinking story is what the blueprints reward.
