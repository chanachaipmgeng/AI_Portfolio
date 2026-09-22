# Documentation index

โครงสร้างเอกสาร AI_Portfolio — แยก **ระบบที่ใช้อยู่** / **ปฏิบัติการ** / **แผน (ทำแล้ว vs ยังไม่ทำ)** / **artifacts**

| Folder | ใช้เมื่อ | ชื่อไฟล์ |
|---|---|---|
| [system/](./system/) | SoT ของระบบที่แก้ทับเมื่อโค้ดเปลี่ยน | ชื่อคงที่ (ไม่มีวันที่) |
| [ops/](./ops/) | Runbook, testing, intake | ชื่อคงที่ |
| [planning/done/](./planning/done/) | แผน/sprint ที่ปิดแล้ว | `topic_YYYY-MM-DD.md` |
| [planning/open/](./planning/open/) | ยังไม่ทำ / ask-first | `topic_YYYY-MM-DD.md` |
| [artifacts/](./artifacts/) | Screenshot, UI guide, eval set (generate ได้) | ตามเครื่องมือ |

รายละเอียดกฎ: [planning/README.md](./planning/README.md) · skill `maintain-docs` · rule `docs-layout`

---

## System (living)

| Document | Audience | Contents |
|---|---|---|
| [system/architecture.md](./system/architecture.md) | Architects | Topology, pillars, ADRs |
| [system/data-model.md](./system/data-model.md) | Backend | PostgreSQL / Neo4j / Redis / sync |
| [system/api.md](./system/api.md) | Integrators | HTTP + SSE narrative |
| [system/frontend.md](./system/frontend.md) | Frontend | Routes, EN/TH, chat, graph, vision |
| [system/security.md](./system/security.md) | Ops / security | Headers, rate limits, media rules |

## Ops

| Document | Audience | Contents |
|---|---|---|
| [ops/runbook.md](./ops/runbook.md) | Ops | Bring-up, schema patches, troubleshooting |
| [ops/pgvector-kafka-dual-run.md](./ops/pgvector-kafka-dual-run.md) | Ops | Flagged pgvector store + Kafka audit playbook |
| [ops/testing.md](./ops/testing.md) | QA | Smoke matrix, Playwright, CI |
| [ops/case-study-intake.md](./ops/case-study-intake.md) | You / agents | Six-Beat intake from other repos |

## Planning — done

| Document | Closed | Contents |
|---|---|---|
| [planning/done/module-split_2026-09-22.md](./planning/done/module-split_2026-09-22.md) | 2026-09-22 | Split chat voice, SSE stream, admin package, seed catalog |
| [planning/done/ask-first-backlog_2026-09-22.md](./planning/done/ask-first-backlog_2026-09-22.md) | 2026-09-22 | Ask-first Epics 1–6 index (closed) |
| [planning/done/prometheus-redis-threads_2026-09-22.md](./planning/done/prometheus-redis-threads_2026-09-22.md) | 2026-09-22 | Metrics + Redis threads |
| [planning/done/elevenlabs-tts_2026-09-22.md](./planning/done/elevenlabs-tts_2026-09-22.md) | 2026-09-22 | ElevenLabs TTS (cache + stream + voice list) |
| [planning/done/hands-expansion_2026-09-22.md](./planning/done/hands-expansion_2026-09-22.md) | 2026-09-22 | Hands bridge → Speak + Graph |
| [planning/done/alembic-bilingual-cms_2026-09-22.md](./planning/done/alembic-bilingual-cms_2026-09-22.md) | 2026-09-22 | Alembic `0002` + Admin Thai overlay |
| [planning/done/kafka-pgvector_2026-09-22.md](./planning/done/kafka-pgvector_2026-09-22.md) | 2026-09-22 | Kafka + pgvector dual-run (flagged) |
| [planning/done/genkit-rag_2026-09-22.md](./planning/done/genkit-rag_2026-09-22.md) | 2026-09-22 | Genkit generator stub (delegates to raw) |
| [planning/done/ux-ui-portfolio-critique_2026-09-22.md](./planning/done/ux-ui-portfolio-critique_2026-09-22.md) | 2026-09-22 | UX/UI critique + polish sprint (P0/P1) |
| [planning/done/improvement-plan_2026-09-20.md](./planning/done/improvement-plan_2026-09-20.md) | 2026-09-20 | Sprints 0–6 (orb, TTS, Silero, Hands) |
| [planning/done/roadmap_2026-09-20.md](./planning/done/roadmap_2026-09-20.md) | 2026-09-20 | Phases 1–8 + polish waves |
| [planning/done/blueprint-alignment_2026-09-20.md](./planning/done/blueprint-alignment_2026-09-20.md) | 2026-09-20 | Vision-doc vs shipped trade-offs |
| [planning/done/qa-punch-list_2026-09-19.md](./planning/done/qa-punch-list_2026-09-19.md) | 2026-09-19 | Visual QA pass notes |

## Planning — open

| Document | Updated | Contents |
|---|---|---|
| — | — | None (ask-first wave closed; open a new dated file under `planning/open/` for follow-ups) |

## Artifacts (generated)

| Path | Regenerate |
|---|---|
| [artifacts/dark-modern/](./artifacts/dark-modern/) | Dark + Modern full tour: `cd e2e && npm run test:dark-modern` |
| [artifacts/click-probe/](./artifacts/click-probe/) | Button/scenario functional probe: `cd e2e && npm run test:click-probe` |
| [artifacts/ui-guide/](./artifacts/ui-guide/) | `cd e2e && npm run test:guide` (+ `:pdf` / `:all`) |
| [artifacts/qa-screenshots/](./artifacts/qa-screenshots/) | Visual QA scripts |
| [artifacts/eval/questions.json](./artifacts/eval/questions.json) | Golden-set for `scripts/eval_chat.py` |

## Repo pointers

| Path | Role |
|---|---|
| [../AGENTS.md](../AGENTS.md) | Agent conventions |
| [../contracts/openapi.yaml](../contracts/openapi.yaml) | OpenAPI 3.1 SoT |
| [../README.md](../README.md) | Demo bring-up |

Local demo: [../README.md](../README.md)
