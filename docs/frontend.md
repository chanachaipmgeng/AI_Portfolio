# Frontend

Angular **19** SPA — **zoneless** change detection, **Signals**, Tailwind, Fraunces + Sora.

App root: `apps/web/`.

## Routes

| Route | Feature folder | Notes |
|---|---|---|
| `/` | `features/home` | Profile from `GET /profile` (fallback seed); featured covers use `coverImageUrl` (seeded architecture SVGs; admin `/media` uploads override) |
| `/work/:slug` | `features/case-studies` | Six-Beat case study + JSON-LD; evidence may be `/media/...` |
| `/graph` | `features/graph-workspace` | sigma.js + graphology; server `x`/`y` layout |
| `/chat` | `features/chat` | SSE GraphRAG client |
| `/vision` | `features/vision` | On-device YOLOv8 playground |
| `/admin/login` | `features/admin` | JWT login |
| `/admin` | `features/admin` | CMS hub — counts + sync status |
| `/admin/projects` | `features/admin` | Project table + cover thumbs |
| `/admin/projects/new\|:id` | `features/admin` | Six-Beat form, cover upload, evidence gallery + reorder |
| `/admin/skills` | `features/admin` | Skills full CRUD |
| `/admin/media` | `features/admin` | Media library (grid, upload, delete) |
| `/admin/profile` | `features/admin` | Profile / experience / education / certs |
| `/resume.html` | `public/resume.html` | Print/PDF resume — hydrates from `GET /profile` + projects (static competencies) |

Lazy-loaded feature chunks keep the initial bundle small (~250 KB raw JS/CSS). Admin uses the same Fraunces/Sora light editorial theme (not a dark dashboard).

### Admin CMS notes

- JWT interceptor on `/api/v1/admin/**`; `FormData` multipart for media upload
- Evidence rows: preview for `image`/`diagram`; **Upload** fills `url` from media API; external/`/assets/...` URLs still allowed
- Public home + Person JSON-LD + **`/resume.html`** read profile API when available (resume falls back to inline seed if API is down)

### Print resume (`/resume.html`)

Standalone HTML (not an Angular route) so print CSS stays clean without SPA chrome. Fetches `GET /api/v1/profile` for header/summary/experience/education/certs/contact and `GET /api/v1/projects` for Selected impact (title, summary, and short `quantifiedResults` blurb). Core competencies remain editorial static copy (not in Profile CMS schema). Seed case studies use interview-safe quantified metrics (upgrade spans, protocol counts, CI gate counts — not soft employer/tech-tag labels).

## Home landing (R&D narrative)

IA adapted from the Front-End R&D Lead UI blueprint — **without** dark cyan/Inter styling or tech claims outside this stack:

1. Brand-first hero (`AI Portfolio`) + role headline + CTAs to `#work` / `/chat`
2. Architecture competencies grid (links to case study, graph, vision, chat)
3. Featured work Z-pattern (CMS projects + live graph/vision demos)
4. Leadership presence (ADRs / verify / runnable demos)
5. Ask AI panel → real GraphRAG `/chat` (not a mocked widget)
6. Fixed Ask AI launcher (bottom-right) on public pages; hidden on `/chat` and `/admin`

Visual language stays Fraunces + Sora on the existing light paper palette.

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
- Node **size** ← `degreeCentrality`; colors switchable Leiden ↔ type via **Auto-Cluster** (client color tween)
- Layout: server `x`/`y` (`layoutX`/`layoutY`); live client ForceAtlas2 supervisor for physics drag (neighbors spring); sync FA2 only if coords missing

## Chat UI

- `POST /api/v1/chat/stream` via `fetch` + `ReadableStream` (not `EventSource`)
- Angular Signals for transcript / streaming / errors
- Citation chips: hover or keyboard focus shows a preview tooltip (`snippet` + kind/channel/score)
- Voice button: browser `SpeechRecognition` / `webkitSpeechRecognition` (no backend STT); Permissions-Policy allows `microphone=(self)`
- Surfaces rate-limit errors (429), cache-hit badge, thumbs feedback, and readable SSE failures

## Edge vision playground

| Piece | Path |
|---|---|
| Page | `features/vision/vision.page.*` |
| Worker | `features/vision/yolo.worker.ts` |
| Session | `features/vision/yolo-session.ts` (WebGPU → WASM) |
| Pre/post | `features/vision/yolo-core.ts` (letterbox, NMS, COCO labels) |

UI FPS sparkline (~60 samples) sits beside numeric meters to show Proxy Worker vs main-thread smoothness.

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

---

## Test & improve

Master index: [testing.md](./testing.md)

### Must-pass smoke

| Case | How | Pass when |
|---|---|---|
| Public pages reachable | Manual / browser | `/`, `/work/:slug`, `/graph`, `/chat`, `/vision` load |
| Graph empty | Manual + API empty payload | Empty state; no Sigma crash |
| Chat errors | Manual after 429 | Friendly rate-limit copy |
| Vision assets | `verify_hardening.py` | `/models/yolov8n.onnx` 200 + COEP |

### Manual checklist

- [ ] Six-Beat case study + JSON-LD in view-source
- [ ] Graph: load → interact; legend + selection panel
- [ ] Chat: stream tokens; cache badge when hit; citation hover preview
- [ ] Vision (Compose): worker smooth; dropped counter rises when busy; main-thread janks
- [ ] Admin hub → media upload → cover/evidence attach; profile edit reflects on home + `/resume.html`
- [ ] `/resume.html` print view shows CMS profile fields (not stale hardcode)
- [ ] `prefers-reduced-motion` reduces hero animations

### Improve backlog

| Pri | Item | Done when |
|---|---|---|
| P0 | Graph empty / loading states | Done — empty copy when 0 nodes; Sigma skipped |
| P0 | Chat error UX | Done — readable 429 / SSE / HTTP errors |
| P1 | Admin sync clarity | Done — notice + PENDING hint + Retrying state |
| P2 | Playwright e2e | Done — smoke, chat, admin-flow, **admin-media** upload, vision isolation (`e2e/`) |
| P3 | Citation previews | Done — hover/focus tooltip from SSE `snippet` |
