# Hands expansion (Epic 3)

**Status:** Shipped — bridge on, Graph pan/zoom, GestureRecognizer default  
**Updated:** 2026-09-22

## Shipped

- `vision.config.ts`: `handsNumHands: 2`, `gestureBridgeEnabled: true`, `useGestureRecognizer: true`, `gestureRecognizerUrl`
- `GestureRecognizerSession` + `mapCannedGesture` / `bridgeKindFromLabels`
- `GestureBridgeService` payload: `dx` / `dy` / `scaleRatio` (+ BroadcastChannel)
- Chat gesture control: pinch / closed_fist → stop Speak; palm / open_palm → stop Speak + stream
- Graph `applyGesture`: pinch zoom, drag pan, palm fit, victory/thumb zoom steps
- `scripts/fetch-hand-model.js` + Dockerfile fetch `gesture_recognizer.task`

## Open (later)

- Dedicated UI toggle on `/vision` to pause publishing without rebuilding
- MSE-free continuous zoom calibration pass on low-FPS laptops
