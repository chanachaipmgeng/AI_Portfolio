---
name: add-i18n-string
description: Add or update EN/TH UI strings for AI_Portfolio public pages. Use when translating UI chrome, adding nav/home/work/profile/chat/graph/vision labels, or fixing missing Thai keys.
---

# Add EN/TH i18n string

## Steps

1. Add the same nested key to:
   - `apps/web/src/assets/i18n/en.json`
   - `apps/web/src/assets/i18n/th.json`
2. In the template: `{{ 'section.key' | translate:locale.locale() }}`
3. Component must `inject(LocaleService)` as `locale` and import `TranslatePipe`.
4. Params: `locale.t('key', { name })` or pipe third arg `{ name: value }` for `{{name}}` placeholders.
5. Chat-facing copy used from TS: `this.locale.t('chat....')` so errors follow locale.
6. Do **not** translate Admin CMS *project body* text or API-seeded Six-Beat fields (English SoT). Admin **chrome** (nav, buttons, status) **does** use i18n.
7. Prefer professional portfolio tone — avoid demo / playground / simulated / interview-ready phrasing in public chrome.
8. Thai tech wording preferences (keep consistent across keys):
   - case study → **กรณีศึกษา** (not เคสสตั๊ด)
   - vision pipeline → **Vision Pipeline** / ระบบประมวลผล Vision (not ท่อวิชัน)
   - on-device → **ประมวลผลบนเบราว์เซอร์** (not บนอุปกรณ์ / มนอุปกรณ์)
   - quality gate → **เกณฑ์วัดคุณภาพ** (not เกตคุณภาพ)

## Sections to keep in sync

| Area | Key prefix examples |
|---|---|
| Shell | `nav.work`, `nav.profile`, `nav.chat` (tab / hub / palette — not header), `nav.graph`, `nav.more`, `nav.admin`, `shell.*`, `appearance.*` (Look panel: lighting / style / accent) |
| Home | `home.*` (featured + hub + profile teaser; no liveDemo Graph/Vision cards) |
| Work index | `work.*` (filtersToggle, showMoreSkills, activeFilters, gallery a11y, empty state) |
| Profile | `profile.*` (competency matrix lede) |
| SEO | `seo.workTitle`, `seo.profileTitle`, … |
| Chat / Voice | `chat.micHint`, `chat.lookingCache`, `chat.stopStream`, barge-in tips, … |
| Command palette | `palette.*` (incl. `openAppearance`, `styleModern` / `styleSimple` / `styleLuxe`, `resetAccent`) |
| Admin / vision / graph runtime | `admin.viewSite`, `admin.loadFailed`, `admin.field.*` / `admin.section*` (CMS chrome labels), `vision.details`, `vision.hands*` (Hands pill + gesture status), `graph.*` (incl. `graph.densityCore`) |

Non-i18n structural catalogs (competency tags/links, diagram fallbacks, contact defaults, matrix buckets): edit `apps/web/src/app/data/site-content.ts` — not the JSON files.

## Speech / Voice

`LocaleService.speechLang()` → `en-US` | `th-TH` for recognition and TTS.
`LocaleService` also loads Noto Sans Thai stylesheet on demand when locale is `th`.

Chat Voice keys to keep in sync when changing mic UX: `chat.micHint`, `chat.micHintServer`, `chat.transcribingHint`, `chat.lookingCache`, `chat.searching`, `chat.sttUnavailable`, `chat.voiceFailed`, `chat.openCaseStudy`, `chat.stopStream`, `chat.followUpsAria`, `chat.bargeInHint`.
