# apps/web — Angular portfolio SPA

Zoneless Angular 19 app for AI_Portfolio. See [docs/frontend.md](../../docs/frontend.md) for product docs.

## Scripts

| Command | Purpose |
|---|---|
| `npm start` | Dev server + `/api` proxy to Compose Nginx |
| `npm run build` | Production build → `dist/web` |
| `npm run sync-ort` | Copy onnxruntime-web WASM into `public/ort` |
| `npm run fetch-model` | Download `yolov8n.onnx` into `public/models` |

## Features

- `/` home, `/work/:slug` Six-Beat case studies, JSON-LD
- `/graph` interactive knowledge graph (ECharts 2D)
- `/chat` GraphRAG SSE client
- `/vision` YOLOv8 worker playground (needs COOP/COEP — prefer Compose URL)
- `/admin/**` CMS

Large ONNX/WASM binaries are **not** committed; Docker build or the scripts above fetch them.
