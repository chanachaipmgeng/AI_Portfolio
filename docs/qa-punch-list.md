# QA punch list

## Grounding + Gemini resilience (2026-09-06 evening)

| Change | Result |
|---|---|
| Six-Beat + quantified + evidence → Project `contextText` | Shipped; hybrid joins full pack (no summary-only coalesce) |
| Profile → Person (`experience` / `contextText`); admin profile PUT upserts | Shipped |
| Hybrid fused top-k 8; Gemini `maxOutputTokens` 1200 | Shipped |
| Gemini 429/5xx tries next model before grounded fallback | Shipped — cascade includes `gemini-flash-lite-latest`; one brief 429 retry |
| Startup sync = PENDING/FAILED only (no full re-embed every restart) | Shipped — protects Gemini quota |

## Gemini Thai tuning (2026-09-06)

| Change | Result |
|---|---|
| Gemini `systemInstruction` (TH/EN professional + GraphRAG-only) | Shipped in `generator.py` |
| WRRF dense bias when `locale=th` (0.70/0.10/0.20) | Shipped in `hybrid.py` |
| Noto Sans Thai + bubble `overflow-wrap` + suggested chips | Shipped on `/chat` |
| PyThaiNLP / Genkit / bilingual CMS | Out of scope (ADR-013) |

## Public pages audit (2026-09-06)

Live check on `http://localhost:18080` after Compose rebuild.

| Page | Result | Notes |
|---|---|---|
| `/` Home EN→TH | Pass | Nav/chrome Thai; headline/about from `profile.i18n.th`; experience bullets stay EN (ADR-013) |
| `/work/:slug` | Pass | Case study HTTP 200; 404 copy via `caseStudy.notFound` i18n |
| `/graph` | Pass | Workspace API 200; prior wave: no duplicate Skill/Technology labels |
| `/chat` EN | Pass | SSE answer English; feedback path covered by e2e |
| `/chat` TH | Pass | Thai script answers after cache locale fix; repeat hit caches same locale only |
| `/vision` | Pass | Route + Start camera e2e (running or readable error) |

### Fixes shipped in this pass

- Semantic cache matches **question similarity + `locale`** (legacy entries = `en`) — was cross-serving EN answers to TH
- Chat `defaultQuestion` refreshes on locale toggle when still on a stock prompt
- Playwright TH Ask assertion; docs/OpenAPI cache note

### Libs

No new frontend libs. Keep `LocaleService` + Web Speech; graph/vision deps already sufficient.

## Prior follow-ups (closed)

| Pri | Area | Change |
|---|---|---|
| P1 | Graph UI | Hide Technology nodes that duplicate Skill labels |
| P1 | E2E ops | Nginx `admin_api_limit` 120r/m burst 60 |
| P2 | Admin i18n | CMS chrome follows EN/TH |
| P2 | Profile TH | Lite `profile.i18n.th` on home |
| P2 | Vision e2e | Camera grant + Start assertion |
| P2 | Hero SVG | Stronger contrast |
| P1 | Chat grounding thin | Six-Beat/Person/evidence in Neo4j + retrieve |
| P1 | Chat Gemini 429 → template only | Model cascade on transient errors |

## Still intentional / out of scope

- Full bilingual project CMS schema, fine-tune cluster, Kafka/pgvector/Genkit
- Markdown renderer in chat bubbles (add only if Gemini markdown becomes hard to read)
- PyThaiNLP / Neo4j English full-text analyzers (CMS SoT remains English; dense multilingual covers Thai queries)
- Server STT/TTS → **Gemini STT preferred** (`GOOGLE_API_KEY`; Whisper fallback via `OPENAI_API_KEY`); Speak remains browser TTS
