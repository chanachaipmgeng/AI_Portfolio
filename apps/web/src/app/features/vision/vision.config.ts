/**
 * Single home for on-device vision tunables (rule: no scattered magic numbers).
 * Sprint 4 adds Details sliders / `?score=` on top of these defaults.
 */
export const VISION_CONFIG = {
  /** YOLOv8 letterbox input edge (px). */
  inputSize: 640,
  /** Detection box confidence floor. */
  scoreThreshold: 0.35,
  /** NMS IoU threshold. */
  iouThreshold: 0.45,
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
  /** Wait for the worker to release ORT sessions before terminating it. */
  disposeTimeoutMs: 1500,
  /** WebGPU threads cap when `crossOriginIsolated`. */
  maxWasmThreads: 4,
} as const;

export type VisionConfig = typeof VISION_CONFIG;
