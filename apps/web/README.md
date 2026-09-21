# apps/web — Angular portfolio SPA

Zoneless Angular 19 app for AI_Portfolio. See [docs/system/frontend.md](../../docs/system/frontend.md) for product docs.

## Scripts

| Command | Purpose |
|---|---|
| `npm start` | Dev server + `/api` proxy to Compose Nginx |
| `npm run build` | Production build → `dist/web` |
| `npm run sync-ort` | Copy onnxruntime-web WASM into `public/ort` |
| `npm run sync-mediapipe` | Copy MediaPipe Tasks Vision wasm into `public/mediapipe` |
| `npm run fetch-model` | Download `yolov8n.onnx` + pose into `public/models` |
| `npm run fetch-face-models` | Copy face-api weights into `public/models/face-api` |
| `npm run fetch-hand-model` | Download `hand_landmarker.task` + `gesture_recognizer.task` into `public/models` |

Silero VAD for chat Voice is fetched via `node ../../scripts/fetch-silero-vad.js` (also during Docker web build).

## Features

- `/` home, `/work/:slug` Six-Beat case studies, JSON-LD
- `/graph` interactive knowledge graph (ECharts 2D)
- Ask dock GraphRAG SSE client (Silero VAD + Gemini TTS Speak stage) — no `/chat` route
- `/vision` on-device YOLO + face enroll/match + MediaPipe Hands (needs COOP/COEP — prefer Compose URL)
- `/admin/**` CMS

Large ONNX / WASM / `.task` binaries are **not** committed; Docker build or the scripts above fetch them.
