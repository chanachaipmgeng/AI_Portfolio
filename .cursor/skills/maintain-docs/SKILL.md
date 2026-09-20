---
name: maintain-docs
description: >-
  Reorganize or update AI_Portfolio docs under system/ops/planning(done|open)/artifacts
  with dated planning filenames. Use when adding plans, closing sprints, moving docs,
  fixing doc links, or when the user asks where done vs open work lives.
---

# Maintain docs layout

## Layout

| Path | Role | Filename |
|---|---|---|
| `docs/system/` | Living SoT (architecture, api, frontend, data-model, security) | Stable — no date |
| `docs/ops/` | Runbook, testing, case-study-intake | Stable — no date |
| `docs/planning/done/` | Closed plans / QA snapshots | `topic_YYYY-MM-DD.md` |
| `docs/planning/open/` | Not done / ask-first | `topic_YYYY-MM-DD.md` |
| `docs/artifacts/` | Generated UI guide, screenshots, eval JSON | Tool-owned |
| `docs/README.md` | Index — keep tables accurate | — |

## Workflows

### New plan (not done)

1. Create `docs/planning/open/<topic>_YYYY-MM-DD.md` (today’s date).
2. Add a row to `docs/README.md` § Planning — open and to `docs/planning/README.md` if needed.
3. Link from `ask-first-backlog_*.md` only if it was listed there.

### Close a plan

1. `git mv docs/planning/open/foo_OLD.md docs/planning/done/foo_CLOSEDATE.md`
2. Move the README row from open → done.
3. Do **not** reopen by editing done files — open a new open/ file instead.

### Ship code that changes SoT

1. Edit `docs/system/*` and/or `docs/ops/*` in place (skill `sync-docs-openapi` for API/UI).
2. If a planning milestone closed, also archive under `planning/done/`.

### Move / rename folders

1. Prefer `git mv`.
2. Grep and fix: `AGENTS.md`, root `README.md`, `.cursor/rules/*`, `.cursor/skills/*/SKILL.md`, `contracts/openapi.yaml`, `e2e/scripts/*`, `scripts/eval_chat.py`.
3. Update relative links inside the moved markdown.

## Do not

- Put dated names on `system/` or `ops/` living docs
- Mix open backlog into `improvement-plan` done archives
- Hand-edit `artifacts/` as source of truth

## Verify

- `docs/README.md` lists every planning file under the right done/open table
- No broken `docs/system/api.md` / `docs/system/frontend.md` stubs at the old root (paths must be `docs/system/…`)
