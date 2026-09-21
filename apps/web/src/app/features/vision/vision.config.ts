/**
 * Single home for on-device vision tunables (rule: no scattered magic numbers).
 * Sprint 4 adds Details sliders / `?score=` on top of these defaults.
 */
export const VISION_CONFIG = {
  /** YOLOv8 letterbox rung. Shipped ONNX inputs are fixed at `modelInputSize`. */
  inputSize: 640,
  modelInputSize: 640,
  inputLadder: [640, 480, 384],
  /** UI FPS below this for `fpsStreak` samples steps the ladder down. */
  fpsLow: 12,
  fpsHigh: 24,
  fpsStreak: 3,
  /** Detection box confidence floor. Slider / `?score=` clamp to this range. */
  scoreThreshold: 0.35,
  scoreMin: 0.05,
  scoreMax: 0.9,
  scoreStep: 0.05,
  /** NMS IoU threshold. Slider clamps to this range. */
  iouThreshold: 0.45,
  iouMin: 0.1,
  iouMax: 0.9,
  iouStep: 0.05,
  /** Pose keypoint confidence floor; lower scores are zeroed. */
  keypointThreshold: 0.35,
  /** Max boxes / poses kept after NMS. */
  maxDetections: 50,
  maxPoses: 25,
  /** face-api cosine similarity floor for a gallery match. */
  faceMatchThreshold: 0.55,
  /** face-api TinyFaceDetector options. */
  faceInputSize: 320,
  faceScoreThreshold: 0.5,
  /**
   * face-api runs on the main thread (no worker port). Cap its cadence so the
   * canvas loop keeps painting between inferences.
   */
  faceMinIntervalMs: 150,
  /**
   * HandLandmarker runs on the main thread. Cap cadence so the canvas loop
   * keeps painting between frames.
   */
  handsMinIntervalMs: 66,
  /** When true, prefer MediaPipe GestureRecognizer (canned labels + landmarks). */
  useGestureRecognizer: true,
  handsNumHands: 2,
  /** Publish pinch/palm/drag to GestureBridgeService + BroadcastChannel. */
  gestureBridgeEnabled: true,
  mediapipeWasmPath: '/mediapipe',
  handLandmarkerUrl: '/models/hand_landmarker.task',
  gestureRecognizerUrl: '/models/gesture_recognizer.task',
  /** Wait for the worker to release ORT sessions before terminating it. */
  disposeTimeoutMs: 1500,
  /** WebGPU threads cap when `crossOriginIsolated`. */
  maxWasmThreads: 4,
  modelCacheName: 'ai-portfolio-vision-models',
  manifestUrl: '/models/manifest.json',
  wasmUrls: ['/ort/ort-wasm-simd-threaded.wasm', '/ort/ort-wasm-simd-threaded.jsep.wasm'],
} as const;

export type VisionConfig = typeof VISION_CONFIG;
