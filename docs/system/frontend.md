# Frontend

Angular **19** SPA — **zoneless** change detection, **Signals**, Tailwind, Outfit + Inter (modern) with Fraunces + Sora for simple/luxe and **Noto Sans Thai** fallback.

App root: `apps/web/`.

## Site content SoT

Structural public content that is not CMS body and not i18n chrome lives in one place:

| Path | Role |
|---|---|
| `data/site-content.ts` | Brand, contact defaults, home competencies, diagram fallbacks (`PROJECT_DIAGRAMS`, including `myhrplus-v4-migration` → `architecture-myhrplus-v4.svg`), profile matrix buckets, command-palette destinations |
| `core/site-content.service.ts` | Injectable accessors + `contact` signal (refreshed from `GET /profile` for the shell footer) |

UI chrome strings stay in `assets/i18n/{en,th}.json`. Profile / project narrative SoT stays on the API (Admin CMS). Prefer editing `site-content.ts` when changing tags, case-study deep links, cover SVG fallbacks, or footer contact defaults.

## Routes

| Route | Feature folder | Notes |
|---|---|---|
| `/` | `features/home` | Three featured studies (`featured=true`, one lead + two supporting); product cover when set, otherwise a client plate — architecture SVGs stay on the case study; proof strip + slim hub; profile link to `/profile` |
| `/work` | `features/work` | Full work index — sticky filter rail (desktop) / collapsible Filters (mobile); search + category / skill / tool-group chips; result count on the results bar; grid cards show a product cover or client plate, a two-line impact, one metric, and three tags (list keeps summary, period, client, and three metrics). Architecture diagrams stay on the case study. `myhrplus-v4-migration` is indexed here and is not a home featured card. Deep links via `?skill=&category=` |
| `/work/:slug` | `features/case-studies` | Meta + **title** + `businessImpact` + metric cards (top 3) + Copy/Ask, plus **Open site** when Evidence has an `http(s)` link, then a product image only when one exists, skill chips, and Six-Beat. Architecture diagrams stay in Evidence. Results beat lists only metrics beyond the top 3 and is omitted when there are none. JSON-LD |
| `/profile` | `features/profile` | Seeded headshot or CMS avatar; hero facts include languages; three-cell stat strip (case-study count → `/work`, skill count → the radar); sticky sub-nav Skills · Experience · About · Education · Certifications. SVG skill radar + competency matrix. Experience is grouped by employer (one `logoUrl` badge) with links to case studies whose `client` matches that employer; leadership points sit on the current role. About follows experience. Optional education/cert `evidenceUrl`. |
| `/graph` | `features/graph-workspace` | ECharts 2D `graph`; server `x`/`y`; default **Core** density (all viewports); Lengthen-edges force; search / filters / inspector; Graph↔List toggle; mini-map, selected-node pulse, neighbor list, Ask AI → Ask dock |
| — | `features/chat` + `shared/ask-dock` | GraphRAG Ask dock (no `/chat` route); FAB / mobile tab / palette / hub open `chat-panel` (`variant="dock"`) via `ChatSessionService` |
| `/vision` | `features/vision` | On-device YOLOv8 detect/pose + face-api Face enroll/match + MediaPipe Hands |
| `/admin/login` | `features/admin` | JWT login |
| `/admin` | `features/admin` | CMS hub — Content stats + Ops (feedback / face) |
| `/admin/projects` | `features/admin` | Project table + filters (All / Published / Draft / Sync failed) |
| `/admin/projects/new\|:id` | `features/admin` | Sectioned Six-Beat form + optional Thai overlay + TOC + sticky Save & sync + public preview |
| `/admin/skills` | `features/admin` | Skills full CRUD |
| `/admin/media` | `features/admin` | Media library (dense grid, alt edit, copy toast, upload, delete) |
| `/admin/profile` | `features/admin` | Chaptered profile form + sticky save |
| `/admin/settings` | `features/admin` | Face login enroll/clear |
| `/resume.html` | `public/resume.html` | Print/PDF resume — follows site lighting + `data-style` + optional accent; ATS print stylesheet |

Lazy-loaded feature chunks keep the initial bundle small (~486 KB raw / **~100 KB estimated gzip** initial JS+CSS — under the Frontend Blueprint &lt;150 KB compressed target). Theme preference is **System / Light / Dark** (`ThemeService.preference` + `cycle()`; resolved `data-theme` is `light` or `dark`; `data-theme-preference` stores the choice; persist `ai-portfolio-theme`) plus high-contrast. Appearance styles **modern / simple / luxe** (`data-style`, `ai-portfolio-style`) and optional accent picker (`ai-portfolio-accent` → derived `--accent*` / `--bg-1` / `--glow` via `theme-palette.ts`; header `app-appearance-panel`). Shared layout tokens in `styles.scss`: `--page-max` (72rem), `--page-max-narrow` (48rem), `--page-max-chat` (dock reading measure), `--page-max-profile` (64rem), `--page-gutter`, `--danger`, plus spacing rhythm `--space-xs`…`--space-2xl`, `--section-y`, `--stack-gap`, `--card-gap`, `--tabbar-clearance`, and `.page-shell` / `--narrow` / `--chat` / `--profile` (shell padding uses `--space-lg` / `--space-2xl`). Admin uses a sidebar **control-room** shell (GraphRAG motif) with shared rail navigation — **public header/footer/Ask FAB are hidden** on `/admin/**`. Router uses `withComponentInputBinding` + `withViewTransitions` (skipped when `prefers-reduced-motion`).

### Icons + signature motion

- Icons: **`@lucide/angular`** (standalone / signal / zoneless). Import per-icon components from `shared/icons.ts` surface sets (`SHELL_ICONS`, `HOME_ICONS`, `CHAT_ICONS`, …). Template: `<svg lucideMic [size]="16" aria-hidden="true"></svg>` beside visible labels — never replace accessible names that Playwright asserts.
- Motion primitives in `shared/`: `appReveal` (IntersectionObserver once; optional `[appRevealVariant]` = `up` | `scale` | `slide-left` | `slide-right` | `blur` | `clip` + `[appRevealDelay]` stagger), `appCountUp`, `appSpotlight`, `appMagnetic`, plus denser interactive `app-constellation` behind the home hero. All respect `prefers-reduced-motion` and high-contrast (`data-contrast="high"` disables constellation / spotlight / scroll-progress / brand gradient).
- Global CSS in `styles.scss`: `.reveal` variants, spotlight overlay, sticky-header scroll-progress (`@supports (animation-timeline: scroll())`), mic listening pulse. Scroll-driven `.sda-rise` / `.sda-grow` and home hero parallax run only inside `@supports (animation-timeline: view())` and `prefers-reduced-motion: no-preference`. Header glass uses `backdrop-filter` on `.site-header::before` only (not the header itself) so the mobile nav drawer stays viewport-fixed.
- Home polish: gradient brand signal, hero identity (avatar, role, availability), three-stat proof strip, slim hub rail, lead + two supporting cards (product cover or client plate; metrics outside the image), four competency chips, profile link, Ask AI banner, contact icon cards; chat bubble enter / suggestion stagger / citation pulse.

### Public nav IA

Primary nav is a fixed left sidebar from 720px up: **Work · Profile · Graph**, with **More** holding Vision · Contact. Chat is not a sidebar destination — open it via the Ask FAB (desktop), bottom tab (≤719px), command palette, home hub, or in-page Ask CTAs. Locale and the Look / Appearance panel sit at the bottom of the sidebar (the panel opens to the right of the rail). **Admin** is footer-only (plus `/admin/login`). Home adds a post-hero **slim quick-link rail** (Work / Profile / Chat / Graph / Vision) under a three-stat proof strip. Under 720px a top bar hamburger opens the same nav as a left drawer.

### Locale (EN / TH)

Public chrome (and Admin CMS chrome + runtime status/errors) is bilingual via `LocaleService` + `assets/i18n/{en,th}.json` (header **EN | TH** toggle; persists `ai_portfolio_locale`). CMS project body text stays English; Admin project edit can store optional `projects.i18n.th` overlays (title / summary / Six-Beat) used when the public locale is Thai. Public home/profile may apply lite `profile.i18n.th` overlays (incl. Thai display `name` and `languages`). Chat POSTs `locale` and optional multi-turn `history` with the stream request; Speak TTS uses `en-US` / `th-TH`. Voice prefers Gemini STT (`GET /chat/stt` + `POST /chat/transcribe` when `GOOGLE_API_KEY` is set), else Whisper (`OPENAI_API_KEY`), else browser Web Speech; a successful transcript fills the composer and, with auto-send on, sends after a 2 s review countdown. Chat empty state shows locale-specific suggested prompt chips that auto-Ask; post-answer follow-ups come from SSE `suggestions` (`meta.promptVersion` names the prompt registry). Semantic cache entries are keyed by question embedding, `locale`, and `promptVersion` (skipped when `history` is non-empty) and invalidated on successful project sync. **Noto Sans Thai** loads on demand when locale is `th` (keeps EN first paint lighter).

### Admin CMS notes

- JWT interceptor on `/api/v1/admin/**`; `FormData` multipart for media upload
- Evidence rows: preview for `image`/`diagram`; **Upload** fills `url` from media API; external/`/assets/...` URLs still allowed
- Public home + Person JSON-LD + **`/resume.html`** read profile API when available (resume falls back to inline seed if API is down)
- **Chrome**: full-height control-room shell (no public header offset); rail nav Hub · Projects · Skills · Media · Profile · Settings; shared theme tokens (`--accent` / `--radius` / display font) with the public site — Appearance picker stays public-only; sync-failed badge under brand when `neo4jSyncStatus === 'FAILED'` (links to Projects)
- **Hub**: Content board (stats) vs Ops card (feedback reweight); face enroll moved to Settings
- **Project edit**: sticky section TOC + sticky Save & sync; Six-Beat fieldset; Open public page → `/work/{slug}`; Evidence/Gallery use shared `admin-media-row` (upload, preview, reorder)
- **Profile**: chaptered fieldsets + sticky save; form chrome labels EN/TH via `admin.field.*` / `admin.section*` (CMS body stays English)
- **Projects list**: client filters All / Published / Draft / Sync failed; desktop table + mobile card stack (≤900px)
- **Settings**: Face login enroll/clear (`data-testid="admin-face-enroll"`)
- **Media**: denser grid; inline alt edit (`PATCH /admin/media/{id}`); copy URL + upload toast via `ToastService`

### Print resume (`/resume.html`)

Standalone HTML (not an Angular route) so print CSS stays clean without SPA chrome. Uses the same lighting / style / accent preference as the public site (`ai-portfolio-theme`, `ai-portfolio-style`, `ai-portfolio-accent`) and resolves theme from those keys or `prefers-color-scheme`. Fetches `GET /api/v1/profile` for header (incl. portrait from `avatarUrl`, falling back to `/assets/avatar-chanachai.jpg`)/summary/languages/experience/education/certs and `GET /api/v1/projects` for Selected impact. **Languages** sit in the header facts line (Thai · English). **Experience** is grouped by employer (logo + nested roles; internships collapse to one note under the parent role). Summary is capped at two paragraphs; role bullets at four; certifications show five priority credentials plus a profile link for the rest; Selected impact keeps five flagship slugs with one metric each. Contact lives only in the action bar. **Skills** remain editorial static copy (not in Profile CMS schema), aligned with the seeded skill set. **Print / Save PDF** keeps the themed sheet, two-column layout, accent headings, and portrait (`print-color-adjust: exact`); only the action bar and load status are hidden. Target length is about two printed pages. If the PDF looks unstyled, enable **Background graphics** in the browser print dialog.

## Home landing (R&D narrative)

IA adapted from the Front-End R&D Lead UI blueprint — **without** dark cyan/Inter styling or tech claims outside this stack:

1. Brand-first hero (`AI Portfolio`) + role headline + avatar, current role, location, and availability + two primary CTAs (`/work`, Ask dock) — desktop **60/40** (`3fr` / `2fr`); one diagram links to `/graph` and does not lead; mobile keeps copy above the diagram. Optional `?intro=1` speech intro (off by default; Skip is i18n).
2. Proof strip: years, published case-study count, skill count, and a link to the profile skill chart (radar stays on `/profile`).
3. Slim quick-link rail to Work · Profile · Chat (Ask dock) · Graph · Vision
4. Featured work: first CMS `featured` project is a full-width lead, the next two sit beside each other. Covers use a non-architecture image (`coverImageUrl` or gallery) when one exists; otherwise a client plate. Metrics sit under the impact line (top 3). Architecture diagrams stay on the case study. **See all work** links to `/work`.
5. Competency chips (four from `≥1100px`; links to case studies)
6. Short profile link → `/profile`
7. Ask AI panel → GraphRAG Ask dock
8. Fixed Ask AI launcher (bottom-right `<button>`) on public pages opens the **Ask dock** — a non-modal right-hand drawer (`shared/ask-dock.component`, `role="dialog"` `aria-modal="false"`, `@defer (when dockOpen())`, width `min(28rem, 100vw)` desktop / `min(22rem, 100vw)` under 1280px) hosting `<app-chat-panel variant="dock">`. Escape closes and focus returns to the launcher; the launcher hides while the dock is open; the dock closes on navigation to `/admin/**`. On `/work/:slug` the case study registers `ChatSessionService.setPageContext` so the dock header shows “Reading: {title}” and the empty state offers a “Tell me about {title}” chip (`chat.contextPrompt`). The launcher is hidden only on `/admin/**`, and while the site footer is in view. On viewports ≤719px a bottom tab bar (Work · Profile · Chat · Graph) replaces the launcher and the dock is `display: none` (the button stays in the DOM, `display: none`). The left sidebar links are **Work · Profile · Graph** (Chat is not a header destination). Footer links are Email · GitHub · LinkedIn · Resume · Admin only.

Visual language for **modern** is Indigo Horizon (vaultx): Outfit display + Inter body, indigo `--accent` `#4f5ef7`, dark near-black field (`--surface` / `--bg-0` `#020308`) with lilac ink (`--accent-ice` `#c5cbff`), light cool surfaces (`#eef1ff`). Body uses indigo radial washes (no circuit tile on modern) and a fixed mesh field (`app-mesh-field`) of three large soft orbs that drift behind public content, colored from `--accent`, `--accent-deep`, and `--accent-ice`. The field stays put under `prefers-reduced-motion`, is omitted on `/admin/**` and high contrast, and is much fainter on simple. The luxe circuit-tile mask stays above it (`body::before` at z-index -1; the field is -2) and still hides on modern, simple, and high contrast. Motion also includes shell mouse-glow, header indigo hairline, hero horizon glow + fold-up, card tilt/beam on home and work, and reveal travel ~44px. Home, `/work`, `/profile`, and case studies share `[appEditorialSection]` (`shared/editorial-section.component.ts`): kicker, large heading, lede, and an optional action, with the head revealed on scroll. `.editorial-card` lifts on hover. Both stay still under reduced motion, high contrast, and simple. There is no scroll-jacking; `.sda-rise` / `.sda-grow` are unchanged. Simple keeps flat radii + Fraunces/Sora + circuit tile off; Luxe keeps warm cream / deep surfaces, soft radii, Fraunces/Sora, and a faint circuit mask. A custom accent from the Appearance panel rewrites `--accent*` tokens. `--accent-deep` and `--accent-ice` drive the orb and speak-stage HUD. SVG assets under `/assets` use a short cache + `?v=` rev bump so encode fixes are not stuck behind `immutable`.

## Six-Beat case study

Above the beats: meta, **title**, `businessImpact` one-liner, horizontal metric cards (top 3 quantified results), then Copy link + Ask AI, plus Open site when Evidence has an external `http(s)` link, then a product image (`app-project-gallery`) only when `coverImageUrl` or the gallery has a non-architecture image, then skill chips. Architecture SVGs are not used as the hero shot. Thai locale shows a short “content in English” hint. Six-Beat itself starts at Situation (problem context). The Results beat lists only quantified results beyond those three cards and is omitted, including its “On this page” link, when that list is empty. On viewports ≤719px each beat is a `<details>` (first open). Reading width uses `--page-max-narrow` / profile-width shells — not a dashboard layout. Evidence diagrams use `.diagram-frame` at reading width (`min(100%, 40rem)`); the lightbox still opens them full size.

Fields rendered from `GET /api/v1/projects/{slug}`:

1. Problem context  
2. Role & scope  
3. Quantified results (only entries beyond the top 3 hero cards; section hidden when that list is empty)  
4. Methodology  
5. Evidence  
6. Lessons learned  

SEO helpers in `core/seo` emit JSON-LD (`Person`, `ProfilePage`, `SoftwareSourceCode`).

## Knowledge graph UI

- Fetches only `GET /api/v1/graph/workspace` (Project nodes may include `slug`)
- Rendered with **ECharts 2D** (`graph`, UMD via `/vendor/echarts.min.js` — do not import `echarts-gl`): first paint is a single static `layout: 'none'` of server ForceAtlas2 `x`/`y` (wide span, no intro animation / no auto force); optional user **Lengthen edges** / Spread burst uses `edgeLength: [140, 280]`
- Node **size** ← `degreeCentrality`; colors by type (default) or Leiden; labels on by default with overlap hiding
- UX: HUD on the viewport (search / type chips / **Graph↔List** / density **Core · All** in the main bar; Top 10/20, Lengthen, Spread, zoom, cluster under a **Controls** disclosure), inspector rail for selection + project jump
- **Default density:** **Core** on every viewport (All is one click away); on the graph view the empty inspector shows a click-project hint + three suggested projects. List view hides that suggestion list, the Key card, and Jump to project (the Project column is that catalog). A non-project list row selects in place and fills the inspector; a project row still opens `/work/{slug}`
- **Mobile (&lt;720px):** starts in **graph** view with **Core** density (Person + all Projects + high-degree Skills; Technology type chip off until enabled) and Graph/List toggle for the list (table-like) mode
- **Mini-map** (`.graph__minimap`, hidden &lt;720px): dots from server `x`/`y` colored by `colorMode`, viewport rect from `chart.convertFromPixel`. Updates on `graphRoam` and after `renderOption` / zoom / fit (rAF, with a dirty flag so a later frame is not dropped). Click → `setOption({ series: [{ center }] })`
- **Selected-node pulse** (`.graph__pulse`): `chart.convertToPixel` on the same update path; 1.6s ring; static ring under `prefers-reduced-motion`
- **Inspector:** neighbors from `collectNeighbors` as `focusNode` buttons (max 8 + “+N”); **Ask AI** opens the Ask dock with a prefilled question (`graph.askAboutQ`). Below 960px, when a node is selected, the card is a bottom sheet (`.graph__card--sheet`, close = `clearSelectionPublic`)
- **Jump to project** card (graph view only) is `@defer (on viewport)` with a placeholder that still exposes the heading so smoke tests can find it
- **Click a Project node** (or a project in the rail) with `slug` → navigate to `/work/{slug}`
- Respects `prefers-reduced-motion`; chart bootstrap errors are separated from API load failures
- Profile skill radar stays lightweight SVG (`app-skill-radar`) — do **not** use ECharts there. Hover/focus a vertex for `radar__tip` (`profile.radarTip`)

## Chat UI

- `POST /api/v1/chat/stream` via `fetch` + `ReadableStream` (not `EventSource`); body includes `locale` plus optional multi-turn `history` (last 6 turns)
- Angular Signals for transcript / streaming / errors; the transcript scrolls inside the viewport and the composer stays pinned. Auto-scroll follows new tokens unless the reader has scrolled up (a “Jump to latest” control sits under the transcript, clear of the last line). Early SSE `status` shows “Checking cache…” / “Searching my experience…” / “Replying…” (`chat.writing`) with typing dots before tokens. Answers are finished conversational turns (`meta.promptVersion` `v4`); follow-up chips continue the thread instead of one long dump
- User and assistant bubbles are visually distinct; assistant turns include Copy. Assistant bubbles render a **safe markdown subset** (bold/lists/code/links); Stop aborts the in-flight stream (`AbortController`)
- Citation chips: hover or keyboard focus shows a preview tooltip (`snippet` + kind/channel/score); chips that match labels cited in the answer are highlighted (`source--cited` / `source--active`); Project sources with `slug` link to `/work/{slug}`. After HTML escape, `renderSafeMarkdown(raw, sources)` turns `\((Project\|Skill\|Person\|Technology\|โปรเจกต์\|ทักษะ\|โปรไฟล์\|เทคโนโลยี): …\)` into `<sup class="cite" data-source="{id}">[n]</sup>` (n = index in `message.sources`). Thai answers prefer the Thai labels (`PROMPT_VERSION` `v4`). Bubble `(mouseover)` / `(focusin)` set `previewSourceId`; click focuses `#cite-chip-{id}`. `speakableText` strips those citation labels and `[n]` so Speak does not read them aloud
- **Export** (`chat.exportMarkdown`, shown when `messages().length`) downloads `# Chat — {date}` + `**Q:**` / `**A:**` + sources as `ai-portfolio-chat-{yyyymmdd}.md` and toasts `chat.exported`
- While the mic is listening, 24 bars (`.voice-wave`) come from `AudioContext` + `AnalyserNode` on the server-STT `mediaStream` (closed in `stopMediaTracks`). Web Speech (no stream) uses CSS pulsing bars. `prefers-reduced-motion` shows static bars. **Silence detection** prefers Silero VAD (`/models/silero_vad.onnx` via `onnxruntime-web`, loaded on first mic use — `silero-vad.ts`); PCM from a `ScriptProcessorNode` is downsampled to 16 kHz. If the model fails to load, time-domain RMS (100 ms interval) is the fallback. After speech is heard, ~1.4 s of silence ends the recording; a **45 s hard cap** (`MAX_RECORD_SECONDS`) and a `0:07 / 0:45` clock (`.rec-clock`) sit beside the wave
- **Barge-in:** while Speak is active, a separate mic stream listens (800 ms grace + consecutive high-prob frames) and calls `stopSpeaking()` + `stopStreaming()` — does not auto-Ask
- The chat UI lives in `features/chat/chat-panel.component` (`variant` `dock`; page variant unused — there is no `/chat` route); mic/STT and review countdown live in `features/chat/voice-capture.service.ts`, Speak/TTS/barge-in in `features/chat/speak-controller.service.ts` (pure helpers in `voice-decision.ts`); the panel keeps transcript/citation UI and re-exposes service signals for the template. The thread itself (`messages`, `question`, `ask()`, Stop, feedback, Export) is in `core/chat-session.service.ts` so every surface shares one conversation
- The Ask dock uses a comfortable reading measure inside the drawer; citation sources stay under each answer (not a duplicate side rail)
- Theme preference is System / Light / Dark; the shell **Appearance** panel also sets style (`modern` / `simple` / `luxe`) and an optional accent color palette
- Suggested prompt chips (locale-aware, including the stock question on an empty thread) and post-answer **follow-up** chips (SSE `suggestions`, sanitized so truncated JSON is dropped) auto-Ask; the composer returns to its placeholder. Answer actions are one icon row (thumbs, Copy, Speak); “Was this useful?” is the group name. Gesture control lives inside the Voice options disclosure
- Voice button (icon-only, fixed footprint, `Ctrl/⌘+M`): prefers Gemini (or Whisper) via `MediaRecorder` → `POST /api/v1/chat/transcribe` when configured; otherwise `SpeechRecognition` / `webkitSpeechRecognition`. Transcription `locale` / `recognition.lang` follows the UI language switcher (EN/TH). The transcript is placed in the textarea; with **auto-send** on (`ai_portfolio_voice_autosend`, default on) a 2 s review countdown (`chat.reviewCountdown`, Ask reads `chat.sendNow`) runs — typing or “Edit instead” cancels it; off = the box is focused for manual send. Failed / 429 transcriptions keep the last blob and offer **Retry transcription** without re-recording. A `.voice-steps` stepper (Transcribe → Search → Answer) tracks the voice-initiated turn. Permissions-Policy allows `microphone=(self)`
- Hero Ask, command palette Ask, case-study / graph Ask CTAs open the dock and may prefill + auto-Ask once
- Empty state shows ≤3 suggestion chips and an empty composer (placeholder only). Voice autosend, the optional ElevenLabs Speak-voice picker, and Gesture control (Vision Hands → stop Speak) live under a Voice options disclosure (`GET /chat/tts` when that provider is configured; preference `ai_portfolio_tts_voice`)
- Speak / Stop: every Ask (typed composer, Voice, hero, command palette) auto-speaks while tokens stream (`ChatSessionService.speakNextAnswer`, unless reduced motion); Thai / unpunctuated prose soft-flushes ~72 chars so TTS starts before SSE `done`. Opens a full-viewport `position: fixed` **speak stage** above the Ask dock (indigo hologram orb, dashed HUD rings, current spoken chunk under the orb, solid Stop control / Escape — Escape stops speech without closing the dock). The orb chunk is `@defer`red; `@if (speakingId())` unmounts the overlay when speech ends (`@defer (when)` only loads the chunk). The Ask dock fade must not leave a CSS `transform` or the stage is trapped in the drawer. The orb is a WebGL2 raymarch: white-hot core, ice-blue filaments and a dotted shell wrapped around an irregular energy volume (intersection of two iso-surfaces of domain-warped value noise baked into a tileable 64³ 3D texture), wisps escaping past the surface, and sparks drifting outward. The analyser level goes through an attack/release envelope inside the component (`uLevel`), a slower size follower (`uBulge`), and a voice-accelerated clock (`uFlow`) so motion speeds up with speech instead of twitching; render resolution is capped at 640 px on the stage. Canvas 2D fallback (no WebGL2 / reduced motion) draws tangled strands, dashed rings, core, and sparks. Manual Speak still works for replaying a finished bubble. `POST /api/v1/chat/tts` (Gemini WAV, Redis-cached) plays through an `AnalyserNode` so the orb level follows the voice; `speechSynthesis` is the fallback (`utterance.onboundary`). Text goes through `features/chat/speech-text.ts` first: `speakableText` strips heading marks, bullets, emphasis, code, and URLs; `speechChunks` cuts it into ≤160-char pieces on sentence punctuation, line breaks (Thai prose has no sentence punctuation; the answers are paragraph/bullet structured), then whitespace, merging short pieces; `softSpeakEnd` flushes mid-stream Thai at clause endings (`ครับ` / spaces). Both Speak and a voice Ask feed those chunks to one pipeline (`enqueueSpeech`): the `/chat/tts` fetch for a chunk starts the moment it exists (`fetchTtsBuffer`, at most 2 in flight) and only playback is queued (`speakChain` → `playBuffer`), so the next clip is already decoded when the current one ends — a 500-char answer used to be one 12–15 s request. Each fetch carries an `AbortController` (12 s timeout, all aborted by Stop); on null the browser voice speaks that chunk and the chain awaits `onend` so chunks never overlap. A Speak turn sticks to the first successful `X-TTS-Provider` (`provider` on later `/chat/tts` bodies) so Gemini and ElevenLabs do not alternate mid-answer; the browser fallback pins one OS `speechSynthesis` voice per locale. A 429/503 from `/chat/tts` pauses server speech for 60 s (free-tier TTS quotas are small) so later chunks go straight to the browser voice. Manual Speak reads up to 1200 chars (≈6 requests). The transcribe fetch has a 45 s abort as well. Before the first token the status line reads `chat.lookingCache` → `chat.searching` → `chat.writing` (SSE `status: generating`). The orb (`app-aura-orb`, `@defer`) accepts Idle / Listening / Thinking / Speaking, is static under reduced motion or high contrast, and pauses while the tab is hidden.
- Thumbs feedback → admin can **Apply feedback policy** to soft-reweight retrieval (not training)
- Surfaces rate-limit errors (429) in the assistant bubble (does not yank it), cache-hit badge, and readable SSE failures

Public shell: from 720px the primary nav is a fixed left sidebar and page content is offset by `16.25rem`. A hamburger under ~720px opens that nav as a left drawer (backdrop, `inert` on main/footer, focus-trap, Escape). At ≤719px a bottom tab bar (Work · Profile · Chat · Graph) replaces the Ask FAB and reserves bottom padding via `--tabbar-clearance`; the desktop Ask launcher opens the Ask dock (drawer, shared thread), stays hidden only on `/admin/**` and hides while the footer is in view. The sidebar links are **Work · Profile · Graph** (Chat is FAB / tab / palette / hub, not a nav link). Ctrl/Cmd+K (and a desktop search button) opens a command palette for pages, case studies, theme/locale/contrast, and “Ask AI”. Theme / appearance: System → Light → Dark, high-contrast Default/High, styles modern / simple / luxe, and accent picker live in the Look panel (`appearance.*` i18n; command palette can open the panel or toggle contrast). Toasts sit above the tab bar. Home hero uses dual CTAs (no inline Ask field); optional `?intro=1` intro; kinetic headline and a diagram link to `/graph`; the post-hero hub is a slim link rail under a three-stat proof strip, then featured work (one lead, two supporting) before competency chips. Case studies show a sticky “On this page” rail (chip bar on small screens), reading progress, Copy link and Ask AI under the metric cards, a product image only when one exists, and previous/next cards; architecture diagrams stay in Evidence; Six-Beat beats collapse into `<details>` under 720px. `/work` has Grid/List (persisted). Grid cards show a product cover or client plate, a two-line impact, one metric, and three tags. Retry on load error, and view transitions on filter/sort. Architecture SVGs use `.diagram-frame` (`object-fit: contain`, inverted on dark theme, unchanged in high contrast). Evidence and hero gallery images share a lightbox (Escape / close). Shared `.page-shell` keeps gutters aligned with the header (`72rem`). Graph, profile, chat markers, and performance notes are in the sections above.

## Edge vision

| Piece | Path |
|---|---|
| Page | `features/vision/vision.page.*` (`cameraErrorKey` maps `getUserMedia` DOMExceptions → `vision.cam*`) |
| Config | `features/vision/vision.config.ts` — input ladder, score / IoU ranges, face / hands cadence, MediaPipe paths, model cache name, dispose timeout |
| Worker | `features/vision/yolo.worker.ts` (`init` with model bytes + `tune`, `tune` without reload, `infer` / `inferSab` per task, `dispose` → `disposed`) |
| Session | `features/vision/yolo-session.ts` (URL or `ArrayBuffer` weights; `setTune`; WebGPU → WASM with a `gpuFallback` reason; `dispose()` releases ORT) |
| Pre/post | `features/vision/yolo-core.ts` (letterbox, ladder + stride, resample back to fixed 640, `nms`, detect + pose parsers) |
| Models | `model-cache.ts` + `/models/manifest.json` (Cache Storage `ai-portfolio-vision-models`; binaries stay gitignored) |
| Face | `features/vision/face-session.ts` + `face-gallery.ts` (face-api.js + IndexedDB) |
| Hands | `features/vision/hands-session.ts` + `gesture-recognizer-session.ts` + `hands-gestures.ts` (HandLandmarker or GestureRecognizer; pinch / palm / drag → preview orb + optional GestureBridge → Ask Speak / `/graph`) |

UI FPS sparkline (~60 samples) sits beside numeric meters to show Proxy Worker vs main-thread smoothness; under `prefers-reduced-motion` the numeric FPS still updates but the trend line is not redrawn. Meters also show the **GPU** line (WebGPU, or why it fell back to WASM), COOP/COEP isolation, and SAB path on/off. At ≥960px the Details rail stays open beside the stage; narrower viewports keep it as a disclosure that opens when the camera starts. Runtime and detection counts appear in that rail while the camera is running. Default overlay is **detect** (YOLO boxes). The masthead is the title, a one-line lede, and the IVAP link. Mode pills wrap. Processing, model, and Start sit on a second toolbar row. Face enroll and the Hands preview live in the rail.

Behavior:

- Camera frames stay in the browser
- Overlay modes: bounding boxes, skeleton/keypoints (`yolov8n-pose`), **both** (two sessions — detect and pose alternate per inference, each refreshing its own layer), **Face** (local enroll/match), or **Hands** (21-point landmark skeleton + pinch/open-palm preview orb; GestureRecognizer canned labels when `useGestureRecognizer`; publishes to GestureBridge for Ask Speak stop + `/graph` pan/zoom when `gestureBridgeEnabled`)
- The privacy line sits in the empty canvas before Start. Details score / overlap sliders and `?score=` retune the next frame without reloading the session. A model picker reads `/models/manifest.json`. First Start streams weights with a progress bar; the same browser’s next Start reads Cache Storage and skips the download.
- Shipped ONNX inputs are fixed at 640. The 640 / 480 / 384 ladder letterboxes at the rung, nearest-resamples back to 640, and widens `inferStride` (1 / 2 / 3) when UI FPS stays low. p50 / p95 infer sit in Details. Snapshot saves the canvas PNG; a video file skips `getUserMedia`.
- Adaptive frame drop while inference is busy; Face and Hands run on the main thread capped at `faceMinIntervalMs` / `handsMinIntervalMs`
- Concurrency switch: **Web Worker** vs **main thread** (intentional jank demo; ignored in Face / Hands mode)
- When `crossOriginIsolated`, worker mode prefers a **SharedArrayBuffer** RGBA ring (ImageBitmap fallback)
- Stop and engine swap ask the worker to `dispose` ORT sessions (bounded wait) before `terminate`; main-thread YOLO and Hands sessions are released too — repeated Start/Stop does not grow the WASM heap
- Errors are typed copy, not raw exceptions: `vision.camDenied` / `camNotFound` / `camBusy` / `camInsecure` / `camGeneric`, `modelLoadFailed`, `inferFailed`
- Assets: `/models/manifest.json`, `/models/yolov8n.onnx`, `/models/yolov8n-pose.onnx`, `/models/face-api/*`, `/models/hand_landmarker.task`, `/models/gesture_recognizer.task`, `/ort/*.wasm`, `/mediapipe/*`

Requires COOP/COEP (Compose site). Local `ng serve` alone is not cross-origin isolated. Nginx must serve `/ort/*.mjs` as `application/javascript` (ORT loads it with a dynamic `import()`); `scripts/verify_hardening.py` checks this.

### Asset scripts

```bash
cd apps/web
npm run sync-ort           # copy ORT WASM into public/ort
npm run sync-mediapipe     # copy MediaPipe Tasks Vision wasm into public/mediapipe
npm run fetch-model        # download yolov8n + pose ONNX and rewrite public/models/manifest.json
npm run fetch-face-models  # copy face-api weights into public/models/face-api
npm run fetch-hand-model   # download hand_landmarker.task + gesture_recognizer.task into public/models
```


## Core Web Vitals posture

Blueprint targets ([Frontend Architecture Blueprint](https://docs.google.com/document/d/1rAS6TnkZhDVHP_k1sG70_ZW8_hfD1wUm/edit)): INP &lt; 50 ms, LCP &lt; 1.2 s, CLS ≈ 0, initial JS &lt; 150 KB compressed.

| Metric | Lab note (Compose `localhost:18080`, Lighthouse mobile, 2026-09-06) |
|---|---|
| Initial JS+CSS (gzip) | **~100 KB** — meets &lt;150 KB compressed |
| TBT | ~10 ms (INP proxy in lab; good) |
| LCP | ~2.9 s lab — fonts/network; mitigations: Outfit+Inter (plus Fraunces/Sora for other styles) on critical path, hero SVG preload + `fetchpriority`, aspect-ratio reserved |
| CLS | Improve with hero/feature `aspect-ratio`; still monitor font swap on cold cache |

Shipped mitigations:

- Non-blocking Google Fonts (preload + `media="print"` swap); **Noto Sans Thai deferred** until TH locale
- Hero SVG: explicit `width`/`height`, `fetchpriority="high"`, `decoding="async"`, `rel=preload`
- `aspect-ratio: 960/640` on hero + featured media shells
- `prefers-reduced-motion` disables decorative animations / view transitions
- Hashed static assets cached 7 days at Nginx
- Vision ORT/models stay on `/vision` lazy routes (not initial bundle)
- `@defer`: home `app-constellation` on idle; profile `app-skill-radar`, case-study `app-project-gallery`, and the graph Jump-to-project card on viewport (placeholders keep the previous empty state / heading)
- `NgOptimizedImage` (`ngSrc`, `priority` on the hero diagram, `sizes` on gallery) with a same-origin `IMAGE_LOADER` passthrough in `app.config.ts` (`config.src`)
- `content-visibility: auto; contain-intrinsic-size: auto 40rem` on home `.section` (not the hero/hub) and profile sections
- Home and graph page SCSS may exceed the 8 kB style budget; those warnings are accepted

## Local develop

```bash
cd apps/web
npm start   # proxy /api → http://localhost:18080 (see proxy.conf.json)
```

Prefer the Compose URL for vision and production-like headers.

---

## Test & improve

Master index: [testing.md](../ops/testing.md)

### Must-pass smoke

| Case | How | Pass when |
|---|---|---|
| Public pages reachable | Manual / browser | `/`, `/work/:slug`, `/graph`, Ask dock, `/vision` load |
| Graph empty | Manual + API empty payload | Empty state; chart does not throw |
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
| P0 | Graph empty / loading states | Done — empty copy when 0 nodes (ECharts 2D; no sigma.js) |
| P0 | Chat error UX | Done — readable 429 / SSE / HTTP errors |
| P1 | Admin sync clarity | Done — notice + PENDING hint + Retrying state |
| P2 | Playwright e2e | Done — smoke (contrast / graph Lengthen edges / SAB meters), chat, admin-flow, **admin-media** upload, vision isolation (`e2e/`) |
| P3 | Citation previews | Done — hover/focus tooltip from SSE `snippet` |
| P3 | Deferred wow UX | Done — pose/SAB/TTS/server FA2/hover video/feedback apply |
| P2 | UX + GraphRAG polish | Done — skeletons, mobile nav, markdown, lightbox, history/suggestions/Stop, RETRIEVAL_QUERY, role check, STT rate split, cache invalidate |
| P2 | Layout polish | Done — page-shell tokens, work filter rail, nav IA, admin chrome hide, case gallery hero, theme tokens |
