# ElevenLabs TTS (Epic 2)

**Status:** Shipped (flagged) — cache + stream endpoint + voice list  
**Updated:** 2026-09-22

## Shipped

- Settings: `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `TTS_PROVIDER=auto|gemini|elevenlabs`
- `apps/api/app/services/tts/elevenlabs.py`
  - Curated voice list (`CURATED_VOICES` + env default)
  - Redis cache `tts:elevenlabs:v1:` (text + locale + voice)
  - `POST …/text-to-speech/{id}/stream?optimize_streaming_latency=3` (buffered MPEG for `decodeAudioData`)
- Gemini cache key namespaced `tts:gemini:v3:`
- `GET /chat/tts` → providers + voices + `defaultVoiceId`
- `POST /chat/tts` accepts optional `voiceId`; response `X-TTS-Provider`
- Ask dock Voice options: Speak-voice `<select>` when ElevenLabs is configured (`ai_portfolio_tts_voice`)
- OpenAPI + `docs/system/api.md` / `frontend.md` aligned
- Metrics: `inc_tts` labels provider

## Open (later)

- True byte-stream to the browser (MSE / websocket) instead of buffering the full clip
- Admin CMS voice picker (public picker is enough for the portfolio dock)
