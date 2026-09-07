# Frontend

Angular **19** SPA — **zoneless** change detection, **Signals**, Tailwind, Fraunces + Sora with **Noto Sans Thai** fallback.

App root: `apps/web/`.

## Routes

| Route | Feature folder | Notes |
|---|---|---|
| `/` | `features/home` | Profile from `GET /profile` (fallback seed); featured covers use `coverImageUrl`; optional `previewVideoUrl` muted hover loop |
| `/work/:slug` | `features/case-studies` | Six-Beat case study + JSON-LD; evidence may be `/media/...` |
| `/graph` | `features/graph-workspace` | sigma.js + graphology; server ForceAtlas2 `x`/`y` + live physics / Auto-Cluster |
| `/chat` | `features/chat` | SSE GraphRAG client (Voice + Speak TTS + thumbs) |
| `/vision` | `features/vision` | On-device YOLOv8 detect/pose playground (SAB when isolated) |
| `/admin/login` | `features/admin` | JWT login |
| `/admin` | `features/admin` | CMS hub — counts + sync status |
| `/admin/projects` | `features/admin` | Project table + cover thumbs |
| `/admin/projects/new\|:id` | `features/admin` | Six-Beat form, cover upload, evidence gallery + reorder |
| `/admin/skills` | `features/admin` | Skills full CRUD |
| `/admin/media` | `features/admin` | Media library (grid, upload, delete) |
| `/admin/profile` | `features/admin` | Profile / experience / education / certs |
| `/resume.html` | `public/resume.html` | Print/PDF resume — hydrates from `GET /profile` + projects (static competencies) |

Lazy-loaded feature chunks keep the initial bundle small (~320 KB raw / **~86 KB estimated gzip** initial JS+CSS — under the Frontend Blueprint &lt;150 KB compressed target). Admin uses the same Fraunces/Sora light editorial theme (not a dark dashboard). Router uses `withComponentInputBinding` + `withViewTransitions` (skipped when `prefers-reduced-motion`).

### Locale (EN / TH)

Public chrome (and Admin CMS chrome + runtime status/errors) is bilingual via `LocaleService` + `assets/i18n/{en,th}.json` (header **EN | TH** toggle; persists `ai_portfolio_locale`). CMS project body text stays English; public home may apply lite `profile.i18n.th` overlays. Chat POSTs `locale` and optional multi-turn `history` with the stream request; Speak TTS uses `en-US` / `th-TH`. Voice prefers Gemini STT (`GET /chat/stt` + `POST /chat/transcribe` when `GOOGLE_API_KEY` is set), else Whisper (`OPENAI_API_KEY`), else browser Web Speech; a successful transcript auto-sends Ask. Chat empty state shows locale-specific suggested prompt chips that auto-Ask; post-answer follow-ups come from SSE `suggestions`. Semantic cache entries are keyed by question embedding **and** `locale` (skipped when `history` is non-empty) and invalidated on successful project sync. **Noto Sans Thai** loads on demand when locale is `th` (keeps EN first paint lighter).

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
- Layout: server ForceAtlas2 (`networkx.forceatlas2_layout` → `layoutX`/`layoutY`); live client FA2 supervisor for physics drag; sync FA2 only if coords missing

## Chat UI

- `POST /api/v1/chat/stream` via `fetch` + `ReadableStream` (not `EventSource`); body includes `locale` plus optional multi-turn `history` (last 6 turns)
- Angular Signals for transcript / streaming / errors; early SSE `status` shows “Checking cache…” / “Searching the graph…” before tokens
- Assistant bubbles render a **safe markdown subset** (bold/lists/code/links); Stop aborts the in-flight stream (`AbortController`)
- Citation chips: hover or keyboard focus shows a preview tooltip (`snippet` + kind/channel/score); chips that match labels cited in the answer are highlighted; Project sources with `slug` link to `/work/{slug}`
- Suggested prompt chips (locale-aware) and post-answer **follow-up** chips (SSE `suggestions`) fill the composer **and** auto-Ask
- Voice button: prefers Gemini (or Whisper) via `MediaRecorder` → `POST /api/v1/chat/transcribe` when configured; otherwise `SpeechRecognition` / `webkitSpeechRecognition`; successful transcript **auto-Ask**s GraphRAG; lang/`locale` follows UI; Permissions-Policy allows `microphone=(self)`
- Speak / Stop: browser `speechSynthesis` after an assistant turn completes (client-only TTS; lang follows UI locale)
- Thumbs feedback → admin can **Apply feedback policy** to soft-reweight retrieval (not training)
- Surfaces rate-limit errors (429) in the assistant bubble (does not yank it), cache-hit badge, and readable SSE failures

Public shell: hamburger nav under ~720px; Ask AI FAB cleared from content with bottom padding on small screens. Six-Beat evidence images open a lightbox (Escape / close).

## Edge vision playground

| Piece | Path |
|---|---|
| Page | `features/vision/vision.page.*` |
| Worker | `features/vision/yolo.worker.ts` |
| Session | `features/vision/yolo-session.ts` (WebGPU → WASM; `numThreads` gated on isolation) |
| Pre/post | `features/vision/yolo-core.ts` (detect NMS + pose COCO-17) |

UI FPS sparkline (~60 samples) sits beside numeric meters to show Proxy Worker vs main-thread smoothness. Meters also show COOP/COEP isolation and SAB path on/off.

Behavior:

- Camera frames stay in the browser
- Overlay modes: bounding boxes, skeleton/keypoints (`yolov8n-pose`), or both
- Adaptive frame drop while inference is busy
- Concurrency switch: **Web Worker** vs **main thread** (intentional jank demo)
- When `crossOriginIsolated`, worker mode prefers a **SharedArrayBuffer** RGBA ring (ImageBitmap fallback)
- Assets: `/models/yolov8n.onnx`, `/models/yolov8n-pose.onnx`, `/ort/*.wasm`

Requires COOP/COEP (Compose site). Local `ng serve` alone is not cross-origin isolated.

### Asset scripts

```bash
cd apps/web
npm run sync-ort      # copy ORT WASM into public/ort
npm run fetch-model  # download yolov8n.onnx into public/models
```

## Core Web Vitals posture

Blueprint targets ([Frontend Architecture Blueprint](https://docs.google.com/document/d/1rAS6TnkZhDVHP_k1sG70_ZW8_hfD1wUm/edit)): INP &lt; 50 ms, LCP &lt; 1.2 s, CLS ≈ 0, initial JS &lt; 150 KB compressed.

| Metric | Lab note (Compose `localhost:18080`, Lighthouse mobile, 2026-09-06) |
|---|---|
| Initial JS+CSS (gzip) | **~86–111 KB** — meets &lt;150 KB compressed |
| TBT | ~10 ms (INP proxy in lab; good) |
| LCP | ~2.9 s lab — fonts/network; mitigations: Fraunces+Sora only on critical path, hero SVG preload + `fetchpriority`, aspect-ratio reserved |
| CLS | Improve with hero/feature `aspect-ratio`; still monitor font swap on cold cache |

Shipped mitigations:

- Non-blocking Google Fonts (preload + `media="print"` swap); **Noto Sans Thai deferred** until TH locale
- Hero SVG: explicit `width`/`height`, `fetchpriority="high"`, `decoding="async"`, `rel=preload`
- `aspect-ratio: 960/640` on hero + featured media shells
- `prefers-reduced-motion` disables decorative animations / view transitions
- Hashed static assets cached 7 days at Nginx
- Vision ORT/models stay on `/vision` lazy routes (not initial bundle)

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
| Vision assets | `verify_hardening.py` | `/models/yolov8n.onnx` (+ pose) 200 + COEP |

### Manual checklist

- [ ] Six-Beat case study + JSON-LD in view-source
- [ ] Home: featured hover video when `previewVideoUrl` set; high-contrast toggle
- [ ] Graph: load → interact; legend + selection panel; Auto-Cluster
- [ ] Chat: stream tokens; Stop; markdown bubble; follow-up chips; cache badge; citation hover + cited highlight; Voice + Speak
- [ ] Vision (Compose): worker smooth; SAB meter when isolated; pose/both overlay; dropped counter rises when busy; main-thread janks
- [ ] Admin hub → media upload → cover/evidence attach; Apply feedback policy; profile edit reflects on home + `/resume.html`
- [ ] `/resume.html` print view shows CMS profile fields (not stale hardcode)
- [ ] Mobile hamburger nav; skeleton loaders; Six-Beat evidence lightbox
- [ ] `prefers-reduced-motion` reduces hero animations

### Improve backlog

| Pri | Item | Done when |
|---|---|---|
| P0 | Graph empty / loading states | Done — empty copy when 0 nodes; Sigma skipped |
| P0 | Chat error UX | Done — readable 429 / SSE / HTTP errors |
| P1 | Admin sync clarity | Done — notice + PENDING hint + Retrying state |
| P2 | Playwright e2e | Done — smoke (contrast / Auto-Cluster / SAB meters), chat, admin-flow, **admin-media** upload, vision isolation (`e2e/`) |
| P3 | Citation previews | Done — hover/focus tooltip from SSE `snippet` |
| P3 | Deferred wow UX | Done — pose/SAB/TTS/server FA2/hover video/feedback apply |
| P2 | UX + GraphRAG polish | Done — skeletons, mobile nav, markdown, lightbox, history/suggestions/Stop, RETRIEVAL_QUERY, role check, STT rate split, cache invalidate |
