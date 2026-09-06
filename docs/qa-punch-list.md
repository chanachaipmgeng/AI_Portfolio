# QA punch list (2026-09-06 Compose rebuild + follow-ups)

Generated after Compose QA, then closed the open adjustments below.

## Pass

| Gate | Result |
|---|---|
| Health | `ok` (postgres/neo4j/redis up) |
| `verify_all.py` | All scripts passed (prior wave) |
| Playwright | Hardened for rate-limit + feedback copy; admin forces EN locale |
| Screenshot report | [index.html](./test-report/index.html) |

## Closed follow-ups

| Pri | Area | Change |
|---|---|---|
| P1 | Graph UI | Workspace hides Technology nodes that duplicate Skill labels; sync skips tech ids already covered by project skills; orphan tech prune after upsert/delete |
| P1 | E2E ops | Nginx `admin_api_limit` 120r/m burst 60 for `/api/v1/admin/` (login still `auth_limit`) |
| P2 | Admin i18n | Admin CMS chrome (nav, titles, primary actions) follows EN/TH locale |
| P2 | Profile TH | Lite `profile.i18n.th` overlay for home headline/about/location/jobTitle when locale=th |
| P2 | Vision e2e | Camera permission grant attempt; assert Start → running **or** readable error without crash |
| P2 | Hero visual | Stronger contrast on `architecture-overview.svg` |

## Still intentional / out of scope

- Full bilingual project CMS schema, fine-tune cluster, Kafka/pgvector/Genkit
- Experience bullets remain English SoT (ADR-013)
- Vision live inference still best verified manually with a real camera on Compose URL
