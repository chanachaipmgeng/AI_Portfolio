---
name: graph-workspace
description: Maintain the AI_Portfolio /graph ECharts 2D knowledge graph UI and workspace API. Use when changing graph-workspace page, echarts-loader, GraphNode slug, Lengthen-edges force, project click-through to case studies, or graph i18n/docs.
---

# Graph workspace (`/graph`)

## Stack (current)

- **API:** `GET /api/v1/graph/workspace` — nodes with `degreeCentrality`, `leidenCommunity`, `x`/`y` (`layoutX`/`layoutY`), optional Project `slug`; edges `HAS_SKILL` / `APPLIED_IN` / `USES_TECH`.
- **UI:** `apps/web/src/app/features/graph-workspace/` — ECharts **2D** `series.type: 'graph'`.
- **Loader:** `echarts-loader.ts` injects UMD `/vendor/echarts.min.js` (copied via `angular.json` assets). Do **not** ESM-import `echarts`/`echarts-gl` (esbuild resolution breaks).
- **Not used:** sigma.js, graphology, echarts-gl / scatter3D (removed; do not reintroduce unless explicitly requested).

## UX contracts

- HUD: search, type filters, **Graph ↔ List**, density **Core · All · Top 20 · Top 10**, By type / By community, Labels, Spread / Lengthen edges, zoom, Fit, Reset.
- **Mobile (&lt;720px):** default `viewMode = 'graph'` + `densityLevel = 'core'` (Person + all Projects + high-degree Skills; Technology type chip **off** until enabled). Desktop keeps `density = all` with Technology on.
- **Core density:** keeps Person/Project; Skills ≈ top ~45% by degree (min 8); if Technology is visible, only top ~6 by degree.
- Inspector rail on the **graph** view: key, selection (neighbors ≤8 + “+N”, Ask AI opens Ask dock with prefilled `graph.askAboutQ`), jump-to-project list. **List** view hides the key, the empty-inspector project suggestions, and Jump to project. A non-project list row calls `selectNode` in place; a project row still opens `/work/{slug}`.
- **Mini-map** (`.graph__minimap`, hidden &lt;720px): dots from server `x`/`y`, viewport rect via `convertFromPixel`. Update on `graphRoam` and after render/zoom/fit. `scheduleOverlay` uses rAF plus a dirty flag so a second call in the same frame is not dropped. Click centers via `setOption({ series: [{ center }] })`.
- **Pulse** (`.graph__pulse`): `convertToPixel` on the same path; static ring under reduced motion.
- Below 960px a selected inspector card is `.graph__card--sheet` (close = `clearSelectionPublic`).
- Jump-to-project card is `@defer (on viewport)` with a placeholder that still shows the heading.
- Labels **on** by default; `labelLayout.hideOverlap` / `moveOverlap: 'shiftY'`.
- Server coords normalized to a wide span (~920) so edges stay long enough for labels.
- First paint is one static `layout: 'none'` of server coords (`animation: false`). Do **not** auto-run a force burst after mount — that looks like the graph rendering twice.
- **Lengthen edges** / Spread = user-triggered short force burst (`repulsion` + `edgeLength: [140, 280]`), then freeze to `layout: 'none'`.
- Click **Project** node (or rail project) with `slug` → `Router.navigate(['/work', slug])`. Other types only update inspector.
- `prefers-reduced-motion`: skip force / layout animation on Lengthen edges.
- Separate errors: `graph.loadError` (API) vs `graph.chartError` (chart bootstrap).
- i18n: keep `graph.densityCore` in both `en.json` / `th.json`.

## When editing

1. Keep OpenAPI `GraphNode.slug` + `docs/system/api.md` / `docs/system/frontend.md` / ADR-010 in sync.
2. Update `graph.*` in **both** `en.json` and `th.json` (skill `add-i18n-string`).
3. After web changes: `docker compose up -d --build web` (not bare restart).
4. Manual check: `/graph` loads, labels readable, Lengthen edges settles, Project click opens case study; on a narrow viewport Core density + Graph/List still work.

## Do not

- Browser → Neo4j Bolt.
- Continuous force physics left running (stutter).
- ECharts on profile skill radar (keep SVG `app-skill-radar`).
- Claim WebGL / 3D / sigma in docs after this wave.
