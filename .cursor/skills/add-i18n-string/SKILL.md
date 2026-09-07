---
name: add-i18n-string
description: Add or update EN/TH UI strings for AI_Portfolio public pages. Use when translating UI chrome, adding nav/home/chat/graph/vision labels, or fixing missing Thai keys.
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
6. Do **not** translate Admin CMS strings or API-seeded profile/project body text.

## Speech / Voice

`LocaleService.speechLang()` → `en-US` | `th-TH` for recognition and TTS.
`LocaleService` also loads Noto Sans Thai stylesheet on demand when locale is `th`.

Chat Voice keys to keep in sync when changing mic UX: `chat.micHint`, `chat.micHintServer`, `chat.transcribingHint`, `chat.lookingCache`, `chat.searching`, `chat.sttUnavailable`, `chat.voiceFailed`, `chat.openCaseStudy`, `chat.stopStream`, `chat.followUpsAria`.

Admin / vision / graph **runtime** errors should also use i18n keys (e.g. `admin.loadFailed`, `graph.loadError`, `vision.statusStopped`) — not hardcoded English in `.ts`.
