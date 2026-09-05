# Frontend

Angular **19** SPA — **zoneless** change detection, **Signals**, Tailwind, Fraunces + Sora.

App root: `apps/web/`.

## Routes

| Route | Feature folder | Notes |
|---|---|---|
| `/` | `features/home` | Brand-first hero + selected work |
| `/work/:slug` | `features/case-studies` | Six-Beat case study + JSON-LD |
| `/graph` | `features/graph-workspace` | sigma.js + graphology + ForceAtlas2 |
| `/chat` | `features/chat` | SSE GraphRAG client |
| `/vision` | `features/vision` | On-device YOLOv8 playground |
| `/admin/login` | `features/admin` | JWT login |
| `/admin/**` | `features/admin` | CMS CRUD + sync status / retry |

Lazy-loaded feature chunks keep the initial bundle small (~250 KB raw JS/CSS).

## Six-Beat case study

Fields rendered from `GET /api/v1/projects/{slug}`:

1. Problem context  
2. Role & scope  
3. Quantified results  
4. Methodology  
5. Evidence  
6. Lessons learned  

SEO helpers in `core/seo` emit JSON-LD (`Person`, `ProfilePage`, `SoftwareSourceCode`).

## Knowledge graph UI

- Fetches only `GET /api/v1/graph/workspace`
- Node **size** ← `degreeCentrality`; **color community** ← `leidenCommunity`
- Layout: ForceAtlas2 in the browser (does not recompute centrality)

## Chat UI

- `POST /api/v1/chat/stream` with `EventSource`-style incremental tokens
- Surfaces rate-limit errors (429) and cache-hit meta when present

## Edge vision playground

| Piece | Path |
|---|---|
| Page | `features/vision/vision.page.*` |
| Worker | `features/vision/yolo.worker.ts` |
| Session | `features/vision/yolo-session.ts` (WebGPU → WASM) |
| Pre/post | `features/vision/yolo-core.ts` (letterbox, NMS, COCO labels) |

Behavior:

- Camera frames stay in the browser
- Adaptive frame drop while inference is busy
- Concurrency switch: **Web Worker** vs **main thread** (intentional jank demo)
- Assets: `/models/yolov8n.onnx`, `/ort/*.wasm` (fetched in Docker / via scripts)

Requires COOP/COEP (Compose site). Local `ng serve` alone is not cross-origin isolated.

### Asset scripts

```bash
cd apps/web
npm run sync-ort      # copy ORT WASM into public/ort
npm run fetch-model  # download yolov8n.onnx into public/models
```

## Core Web Vitals posture

- Non-blocking Google Fonts (preload + `media="print"` swap) in `index.html`
- Hero SVG: explicit `width`/`height`, `fetchpriority="high"`, `decoding="async"`
- `prefers-reduced-motion` disables decorative animations
- Hashed static assets cached 7 days at Nginx

## Local develop

```bash
cd apps/web
npm start   # proxy /api → http://localhost:18080 (see proxy.conf.json)
```

Prefer the Compose URL for vision and production-like headers.
