# Frontend

Angular **19** SPA — **zoneless** change detection, **Signals**, Tailwind, Fraunces + Sora with **Noto Sans Thai** fallback.

App root: `apps/web/`.

## Routes

| Route | Feature folder | Notes |
|---|---|---|
| `/` | `features/home` | Featured work only (`featured=true`); profile teaser links to `/profile`; covers use `coverImageUrl`; optional `previewVideoUrl` muted hover loop |
| `/work` | `features/work` | Full work index — sticky filter rail (desktop) / collapsible Filters (mobile); search + category / skill / tool-group chips (skills preview + show more); active filter strip; deep links via `?skill=&category=` |
| `/work/:slug` | `features/case-studies` | Cover/gallery hero + meta row + Six-Beat + JSON-LD; evidence may be `/media/...` |
| `/profile` | `features/profile` | Seeded headshot (`/assets/avatar-chanachai.jpg`) or CMS avatar; stats; about; languages; SVG skill radar + skill matrix; experience / education / certs (optional `evidenceUrl` proof links) |
| `/graph` | `features/graph-workspace` | ECharts 2D `graph`; server `x`/`y` spread wide for readable labels; Lengthen-edges force; search / filters / inspector |
| `/chat` | `features/chat` | SSE GraphRAG client (Voice + Speak TTS + thumbs) |
| `/vision` | `features/vision` | On-device YOLOv8 detect/pose + face-api Face enroll/match (IndexedDB) |
| `/admin/login` | `features/admin` | JWT login |
| `/admin` | `features/admin` | CMS hub — counts + sync status |
| `/admin/projects` | `features/admin` | Project table + cover thumbs |
| `/admin/projects/new\|:id` | `features/admin` | Six-Beat form, category / client / period, cover + slideshow gallery upload & reorder, evidence gallery |
| `/admin/skills` | `features/admin` | Skills full CRUD |
| `/admin/media` | `features/admin` | Media library (grid, upload, delete) |
| `/admin/profile` | `features/admin` | Profile / avatar + resume URL / availability / years / languages / experience / education / certs (`evidenceUrl`) |
| `/resume.html` | `public/resume.html` | Print/PDF resume — hydrates from `GET /profile` + projects (static competencies) |

Lazy-loaded feature chunks keep the initial bundle small (~486 KB raw / **~100 KB estimated gzip** initial JS+CSS — under the Frontend Blueprint &lt;150 KB compressed target). Theme tokens support **light / dark** (`ThemeService`, `data-theme`, persist `ai-portfolio-theme`) plus high-contrast. Shared layout tokens in `styles.scss`: `--page-max` (72rem), `--page-max-narrow` (48rem chat/case), `--page-max-profile` (64rem), `--page-gutter`, `--danger`, plus `.page-shell` / `--narrow` / `--profile`. Admin uses a sidebar **control-room** shell (GraphRAG motif) with shared rail navigation — **public header/footer/Ask FAB are hidden** on `/admin/**`. Router uses `withComponentInputBinding` + `withViewTransitions` (skipped when `prefers-reduced-motion`).

### Icons + signature motion

- Icons: **`@lucide/angular`** (standalone / signal / zoneless). Import per-icon components from `shared/icons.ts` surface sets (`SHELL_ICONS`, `HOME_ICONS`, `CHAT_ICONS`, …). Template: `<svg lucideMic [size]="16" aria-hidden="true"></svg>` beside visible labels — never replace accessible names that Playwright asserts.
- Motion primitives in `shared/`: `appReveal` (IntersectionObserver once), `appCountUp`, `appSpotlight`, `appMagnetic`, plus `app-constellation` canvas behind the home hero. All respect `prefers-reduced-motion` and high-contrast (`data-contrast="high"` disables constellation / spotlight / scroll-progress).
- Global CSS in `styles.scss`: `.reveal` / `.is-revealed`, spotlight overlay, sticky-header scroll-progress (`@supports (animation-timeline: scroll())`), mic listening pulse.

### Public nav IA

Primary header links: **Work · Profile · Chat · Graph**. **More** disclosure holds Vision · Contact. Theme / locale / contrast sit in a control cluster. **Admin** is footer-only (plus `/admin/login`). Home adds a post-hero **quick-link hub** (Work / Profile / Chat / Graph / Vision). Under ~720px the header collapses to a hamburger.

### Locale (EN / TH)

Public chrome (and Admin CMS chrome + runtime status/errors) is bilingual via `LocaleService` + `assets/i18n/{en,th}.json` (header **EN | TH** toggle; persists `ai_portfolio_locale`). CMS project body text stays English; public home/profile may apply lite `profile.i18n.th` overlays (incl. Thai display `name`). Chat POSTs `locale` and optional multi-turn `history` with the stream request; Speak TTS uses `en-US` / `th-TH`. Voice prefers Gemini STT (`GET /chat/stt` + `POST /chat/transcribe` when `GOOGLE_API_KEY` is set), else Whisper (`OPENAI_API_KEY`), else browser Web Speech; a successful transcript auto-sends Ask. Chat empty state shows locale-specific suggested prompt chips that auto-Ask; post-answer follow-ups come from SSE `suggestions`. Semantic cache entries are keyed by question embedding **and** `locale` (skipped when `history` is non-empty) and invalidated on successful project sync. **Noto Sans Thai** loads on demand when locale is `th` (keeps EN first paint lighter).

### Admin CMS notes

- JWT interceptor on `/api/v1/admin/**`; `FormData` multipart for media upload
- Evidence rows: preview for `image`/`diagram`; **Upload** fills `url` from media API; external/`/assets/...` URLs still allowed
- Public home + Person JSON-LD + **`/resume.html`** read profile API when available (resume falls back to inline seed if API is down)

### Print resume (`/resume.html`)

Standalone HTML (not an Angular route) so print CSS stays clean without SPA chrome. Fetches `GET /api/v1/profile` for header/summary/languages/experience/education/certs/contact and `GET /api/v1/projects` for Selected impact (title, summary, and short `quantifiedResults` blurb). Core competencies remain editorial static copy (not in Profile CMS schema). Seed case studies use interview-safe quantified metrics (upgrade spans, protocol counts, CI gate counts — not soft employer/tech-tag labels).

## Home landing (R&D narrative)

IA adapted from the Front-End R&D Lead UI blueprint — **without** dark cyan/Inter styling or tech claims outside this stack:

1. Brand-first hero (`AI Portfolio`) + role headline + CTAs to `/work` / `/chat` / `/profile`
2. Quick-link hub to Work · Profile · Chat · Graph · Vision
3. Architecture competencies grid (2×2 from `≥720px`; links to case study, graph, vision, chat)
4. Featured work Z-pattern (CMS projects marked `featured`) + **See all work** link to `/work`
5. Profile teaser (years, projects, location) → `/profile`
6. Ask AI panel → GraphRAG `/chat`
7. Fixed Ask AI launcher (bottom-right) on public pages; hidden on `/chat`, `/graph`, and `/admin`. On viewports ≤719px it collapses to an icon after 200px of scroll, and it hides while the site footer is in view.

Visual language stays Fraunces + Sora; dark/light via theme tokens (`--surface`, `--ink`, `--danger`, …). SVG assets under `/assets` use a short cache + `?v=` rev bump so encode fixes are not stuck behind `immutable`.

## Six-Beat case study

Above the beats: optional `app-project-gallery` (gallery or cover) and a single meta row (category · period · client · skills). Reading width uses `--page-max-narrow` / profile-width shells — not a dashboard layout.

Fields rendered from `GET /api/v1/projects/{slug}`:

1. Problem context  
2. Role & scope  
3. Quantified results  
4. Methodology  
5. Evidence  
6. Lessons learned  

SEO helpers in `core/seo` emit JSON-LD (`Person`, `ProfilePage`, `SoftwareSourceCode`).

## Knowledge graph UI

- Fetches only `GET /api/v1/graph/workspace` (Project nodes may include `slug`)
- Rendered with **ECharts 2D** (`graph`, UMD via `/vendor/echarts.min.js` — do not import `echarts-gl`): server ForceAtlas2 `x`/`y` normalized to a wide span so edges stay long and labels remain readable; optional force burst (**Lengthen edges** / Spread) with `edgeLength: [140, 280]`
- Node **size** ← `degreeCentrality`; colors by type (default) or Leiden; labels on by default with overlap hiding
- UX: HUD on the viewport (search / type chips / view tools), inspector rail for selection + project jump
- **Click a Project node** (or a project in the rail) with `slug` → navigate to `/work/{slug}`
- Respects `prefers-reduced-motion`; chart bootstrap errors are separated from API load failures
- Profile skill radar stays lightweight SVG (`app-skill-radar`) — do **not** use ECharts there

## Chat UI

- `POST /api/v1/chat/stream` via `fetch` + `ReadableStream` (not `EventSource`); body includes `locale` plus optional multi-turn `history` (last 6 turns)
- Angular Signals for transcript / streaming / errors; the transcript scrolls inside the viewport and the composer stays pinned. Auto-scroll follows new tokens unless the reader has scrolled up (a “Jump to latest” control returns). Early SSE `status` shows “Checking cache…” / “Searching the graph…” with typing dots before tokens
- User and assistant bubbles are visually distinct; assistant turns include Copy. Assistant bubbles render a **safe markdown subset** (bold/lists/code/links); Stop aborts the in-flight stream (`AbortController`)
- Citation chips: hover or keyboard focus shows a preview tooltip (`snippet` + kind/channel/score); chips that match labels cited in the answer are highlighted; Project sources with `slug` link to `/work/{slug}`. Inline `(Project: …)` / `(Skill: …)` mentions become superscript `[n]` markers that highlight and focus the matching chip (client-side only)
- Export downloads the transcript as Markdown. While the mic is listening, a waveform (Web Audio) or static bars (reduced motion / Web Speech) shows in the composer
- Theme preference is System / Light / Dark (`ThemeService.cycle`); the shell button shows the current state
- Suggested prompt chips (locale-aware) and post-answer **follow-up** chips (SSE `suggestions`, sanitized so truncated JSON is dropped) fill the composer **and** auto-Ask
- Voice button: prefers Gemini (or Whisper) via `MediaRecorder` → `POST /api/v1/chat/transcribe` when configured; otherwise `SpeechRecognition` / `webkitSpeechRecognition`; successful transcript **auto-Ask**s GraphRAG; lang/`locale` follows UI; Permissions-Policy allows `microphone=(self)`
- `/chat?q=` prefills the composer and auto-asks once, then the query param is removed (`replaceUrl`)
- Speak / Stop: browser `speechSynthesis` after an assistant turn completes (client-only TTS; lang follows UI locale)
- Thumbs feedback → admin can **Apply feedback policy** to soft-reweight retrieval (not training)
- Surfaces rate-limit errors (429) in the assistant bubble (does not yank it), cache-hit badge, and readable SSE failures

Public shell: hamburger under ~720px opens an overlay drawer (backdrop, `inert` on main/footer, focus-trap, Escape). At ≤719px a bottom tab bar (Work · Profile · Chat · Graph) replaces the Ask FAB and reserves bottom padding; the desktop Ask FAB stays hidden on `/chat`, `/graph`, and `/admin/**` and hides while the footer is in view. Ctrl/Cmd+K (and a desktop search button) opens a command palette for pages, case studies, theme/locale/contrast, and “Ask AI”. Theme cycles System → Light → Dark. Toasts sit above the tab bar. Home hero has an Ask field that navigates to `/chat?q=`, a kinetic headline, and a diagram link to `/graph`; the post-hero hub is a 5-tile bento (`home.hubAria` unchanged). Case studies show a sticky “On this page” rail (chip bar on small screens), reading progress, Copy link, Ask AI, and previous/next cards. `/work` has Grid/List (persisted) and view transitions on filter/sort. Architecture SVGs use `.diagram-frame` (`object-fit: contain`, inverted on dark theme, unchanged in high contrast). `/work` shows a result count and Recent / Impact sort; cards without a cover use a category placeholder. Evidence and hero gallery images share a lightbox (Escape / close). Shared `.page-shell` keeps gutters aligned with the header (`72rem`). Profile has a sticky section sub-nav (scroll-spy). Graph canvas has a mini-map, a selected-node pulse, neighbor chips, and Ask AI (`/chat?q=`). Heavy widgets use `@defer`; same-origin images use `NgOptimizedImage`. Scroll-driven `.sda-rise` / `.sda-grow` run only when `animation-timeline: view()` is supported and motion is not reduced.

## Edge vision playground

| Piece | Path |
|---|---|
| Page | `features/vision/vision.page.*` |
| Worker | `features/vision/yolo.worker.ts` |
| Session | `features/vision/yolo-session.ts` (WebGPU → WASM; `numThreads` gated on isolation) |
| Pre/post | `features/vision/yolo-core.ts` (detect NMS + pose COCO-17) |
| Face | `features/vision/face-session.ts` + `face-gallery.ts` (face-api.js + IndexedDB) |

UI FPS sparkline (~60 samples) sits beside numeric meters to show Proxy Worker vs main-thread smoothness. Meters also show COOP/COEP isolation and SAB path on/off. On narrow viewports meters sit in a **Details** disclosure; desktop keeps the full metrics column.

Behavior:

- Camera frames stay in the browser
- Overlay modes: bounding boxes, skeleton/keypoints (`yolov8n-pose`), both, or **Face** (local enroll/match)
- Adaptive frame drop while inference is busy
- Concurrency switch: **Web Worker** vs **main thread** (intentional jank demo; ignored in Face mode)
- When `crossOriginIsolated`, worker mode prefers a **SharedArrayBuffer** RGBA ring (ImageBitmap fallback)
- Assets: `/models/yolov8n.onnx`, `/models/yolov8n-pose.onnx`, `/models/face-api/*`, `/ort/*.wasm`

Requires COOP/COEP (Compose site). Local `ng serve` alone is not cross-origin isolated.

### Asset scripts

```bash
cd apps/web
npm run sync-ort           # copy ORT WASM into public/ort
npm run fetch-model        # download yolov8n.onnx into public/models
npm run fetch-face-models  # copy face-api weights into public/models/face-api
```


## Core Web Vitals posture

Blueprint targets ([Frontend Architecture Blueprint](https://docs.google.com/document/d/1rAS6TnkZhDVHP_k1sG70_ZW8_hfD1wUm/edit)): INP &lt; 50 ms, LCP &lt; 1.2 s, CLS ≈ 0, initial JS &lt; 150 KB compressed.

| Metric | Lab note (Compose `localhost:18080`, Lighthouse mobile, 2026-09-06) |
|---|---|
| Initial JS+CSS (gzip) | **~100 KB** — meets &lt;150 KB compressed |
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
- [ ] Graph: load → interact; HUD (By type / Labels / Lengthen edges); Project click → case study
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
| P2 | Playwright e2e | Done — smoke (contrast / graph Lengthen edges / SAB meters), chat, admin-flow, **admin-media** upload, vision isolation (`e2e/`) |
| P3 | Citation previews | Done — hover/focus tooltip from SSE `snippet` |
| P3 | Deferred wow UX | Done — pose/SAB/TTS/server FA2/hover video/feedback apply |
| P2 | UX + GraphRAG polish | Done — skeletons, mobile nav, markdown, lightbox, history/suggestions/Stop, RETRIEVAL_QUERY, role check, STT rate split, cache invalidate |
| P2 | Layout polish | Done — page-shell tokens, work filter rail, nav IA, admin chrome hide, case gallery hero, theme tokens |
