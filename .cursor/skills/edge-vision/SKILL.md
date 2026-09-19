---
name: edge-vision
description: Maintain the AI_Portfolio on-device vision page (YOLOv8 worker, face-api, admin face login). Use when changing vision.page, yolo worker/session/core, face gallery, model fetch scripts, or COOP/COEP headers.
---

# Edge vision (`/vision`)

On-device only (ADR-007). Camera frames never leave the browser. Admin face login sends a descriptor, not a frame.

## Assets

```bash
cd apps/web
npm run sync-ort           # scripts/sync-ort-assets.js → public/ort
npm run fetch-model        # scripts/fetch-yolo-model.js → yolov8n.onnx, yolov8n-pose.onnx
npm run fetch-face-models  # scripts/fetch-face-api-models.js → public/models/face-api
```

Model binaries are gitignored. Nginx caches `.onnx` / `.wasm` for 7 days (`immutable`).

## Runtime

- Page: `apps/web/src/app/features/vision/vision.page.ts` — `start()` / `stop()` / `swapEngine()` / `releaseEngine()`; `cameraErrorKey()` maps `getUserMedia` DOMExceptions to `vision.cam*`.
- Config: `vision.config.ts` — `inputSize` 640, `scoreThreshold` 0.35, `iouThreshold` 0.45, `keypointThreshold` 0.35, `faceMatchThreshold` 0.55, `faceInputSize` 320, `faceMinIntervalMs` 150, `disposeTimeoutMs` 1500, `maxWasmThreads` 4. Change numbers here only.
- Worker: `yolo.worker.ts` — `init { models[], preferWebGpu }` → `ready { backend, gpuFallback, sab }`; `infer` / `inferSab` carry `task` and return `result { task, … }`; `dispose` → `disposed`. One `YoloSession` per task. Face path stays on the main thread (capped by `faceMinIntervalMs`).
- Session: `yolo-session.ts` — `init()` returns `{ backend, gpuFallback }`; `dispose()` calls `InferenceSession.release()`; `numThreads` only when `crossOriginIsolated`.
- Pre/post: `yolo-core.ts` — `letterboxImageData`, `iou`, `nms`, `parseYoloOutput`, `parseYoloPoseOutput` (defaults from config). Specs: `yolo-core.spec.ts`, `vision.page.spec.ts`.
- Face: `face-session.ts` + `face-gallery.ts` (IndexedDB `ai-portfolio-face-gallery`).
- “Both” = detect + pose sessions alternating per inference; `onInferResult(task, …)` refreshes only that task’s layer so boxes and skeletons stay on screen together.
- Meters: Details shows a **GPU** row (`vision.gpuWebgpu` / `gpuNoApi` / `gpuFailed` / `gpuNotRequested`) whenever a YOLO engine is loaded.
- COOP `same-origin` + COEP `credentialless` live in `infra/nginx/security-headers.conf`. Bare `ng serve` is not isolated.

## When editing

1. Keep EN/TH `vision.*` keys together (skill `add-i18n-string`); error copy keys: `camDenied`, `camNotFound`, `camBusy`, `camInsecure`, `camGeneric`, `modelLoadFailed {{detail}}`, `inferFailed {{detail}}`.
2. Anything that drops a session must go through `releaseEngine()` (worker `dispose` → `disposed` → `terminate`; main sessions `dispose()`).
3. Keep `GpuFallback` typed end-to-end (session → worker `ready` → page signal → template).
4. New thresholds go in `vision.config.ts`; Sprint 4 turns them into sliders / `?score=`.
5. Extend the Karma specs when touching parsers or error mapping: `cd apps/web && npx ng test --watch=false --browsers=ChromeHeadless`.
6. After nginx or web asset changes: `docker compose up -d --build web nginx`, then `docker compose exec nginx nginx -s reload` if the edge config is bind-mounted and the master did not restart. `/ort/*.mjs` must stay `application/javascript`.

## Verify

- `cd apps/web && npx ng test --watch=false --browsers=ChromeHeadless` — letterbox / NMS / pose parse / camera error keys.
- `e2e/tests/vision-isolation.spec.ts` — COOP/COEP and Start camera (running or readable error).
- `python scripts/verify_hardening.py` — `HEAD /models/yolov8n.onnx` + COEP + cache headers.
- Manual: Start → Stop ×20 on Compose, worker WASM heap flat in DevTools; Details GPU row reads WebGPU or a fallback reason.
- Admin cosine: `apps/api/tests/test_face_match.py`.

## Do not

- Upload camera frames to `/admin/media`.
- Add a liveness claim. Face login is a single descriptor vs `users.face_embedding` JSONB.
- Ship model weights in git.
