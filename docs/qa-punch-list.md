# QA punch list (2026-09-06 Compose rebuild)

Generated after `docker compose up --build`, `verify_all`, Playwright, `npm run test:report`, and `npm run test:tour`.

## Pass

| Gate | Result |
|---|---|
| Health | `ok` (postgres/neo4j/redis up) |
| `verify_all.py` | All scripts passed |
| Playwright | 21 passed (after e2e hardening for rate-limit + feedback copy) |
| Screenshot report | Pass except vision camera = partial (expected) |
| Interactive tour | EN/TH, locale on chat POST, Speak, Apply feedback, preview videos ×4 |

Report: [index.html](./test-report/index.html)

## Fixed in this pass (P0)

- Chat e2e expected obsolete “Thanks — stored for review” → match reweight copy
- Admin e2e flakes under Nginx `api_limit` after hardening burst → reload retries + `workers: 2`
- TH home screenshot switched back to EN before capture → fixed in `capture-test-report.mjs`

## Open adjustments

| Pri | Area | Issue | Suggested follow-up |
|---|---|---|---|
| P1 | Graph UI | Duplicate labels on canvas (e.g. Docker/Neo4j appear twice) | Dedupe Skill vs Technology display labels or merge sync extraction |
| P1 | E2E ops | Running `verify_hardening` then full parallel Playwright trips API 429 | Prefer cool-down or `workers: 2` (done); optional raise admin whitelist |
| P2 | i18n | After TH, CMS headline/experience stay English | Intentional ADR-013; bilingual CMS schema only if requested |
| P2 | Admin | Admin chrome stays English when TH selected | Intentional; translate Admin only if requested |
| P2 | Vision | Camera/inference not in automated/headless tour | Manual on Compose URL with mic/camera permission |
| P2 | Hero visual | Architecture SVG can read as a faint empty panel on light paper | Increase SVG contrast or use a stronger cover for hero |

## Out of scope

Fine-tune cluster, bilingual Postgres fields, Kafka/pgvector/Genkit.
