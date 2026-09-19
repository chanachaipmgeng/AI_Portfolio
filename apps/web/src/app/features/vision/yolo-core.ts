import { VISION_CONFIG } from './vision.config';

/** COCO 80 class labels for YOLOv8 detection. */
export const COCO_LABELS = [
  'person', 'bicycle', 'car', 'motorcycle', 'airplane', 'bus', 'train', 'truck', 'boat',
  'traffic light', 'fire hydrant', 'stop sign', 'parking meter', 'bench', 'bird', 'cat', 'dog',
  'horse', 'sheep', 'cow', 'elephant', 'bear', 'zebra', 'giraffe', 'backpack', 'umbrella',
  'handbag', 'tie', 'suitcase', 'frisbee', 'skis', 'snowboard', 'sports ball', 'kite',
  'baseball bat', 'baseball glove', 'skateboard', 'surfboard', 'tennis racket', 'bottle',
  'wine glass', 'cup', 'fork', 'knife', 'spoon', 'bowl', 'banana', 'apple', 'sandwich',
  'orange', 'broccoli', 'carrot', 'hot dog', 'pizza', 'donut', 'cake', 'chair', 'couch',
  'potted plant', 'bed', 'dining table', 'toilet', 'tv', 'laptop', 'mouse', 'remote',
  'keyboard', 'cell phone', 'microwave', 'oven', 'toaster', 'sink', 'refrigerator', 'book',
  'clock', 'vase', 'scissors', 'teddy bear', 'hair drier', 'toothbrush',
] as const;

export interface Detection {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  score: number;
  classId: number;
  label: string;
}

export type OrtBackend = 'webgpu' | 'wasm';

export interface LetterboxMeta {
  scale: number;
  padX: number;
  padY: number;
  inputSize: number;
}

export function letterboxImageData(
  source: ImageData,
  inputSize: number = VISION_CONFIG.inputSize,
): { tensor: Float32Array; meta: LetterboxMeta } {
  const { width: srcW, height: srcH } = source;
  const scale = Math.min(inputSize / srcW, inputSize / srcH);
  const newW = Math.round(srcW * scale);
  const newH = Math.round(srcH * scale);
  const padX = Math.floor((inputSize - newW) / 2);
  const padY = Math.floor((inputSize - newH) / 2);

  const canvas = new OffscreenCanvas(inputSize, inputSize);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgb(114,114,114)';
  ctx.fillRect(0, 0, inputSize, inputSize);

  const tmp = new OffscreenCanvas(srcW, srcH);
  const tctx = tmp.getContext('2d')!;
  tctx.putImageData(source, 0, 0);
  ctx.drawImage(tmp, 0, 0, srcW, srcH, padX, padY, newW, newH);

  const resized = ctx.getImageData(0, 0, inputSize, inputSize);
  const tensor = new Float32Array(3 * inputSize * inputSize);
  for (let i = 0; i < inputSize * inputSize; i++) {
    tensor[i] = resized.data[i * 4] / 255;
    tensor[i + inputSize * inputSize] = resized.data[i * 4 + 1] / 255;
    tensor[i + 2 * inputSize * inputSize] = resized.data[i * 4 + 2] / 255;
  }

  return {
    tensor,
    meta: { scale, padX, padY, inputSize },
  };
}

/** Step the preprocess rung after a streak of low or high UI FPS. */
export function nextInputSize(current: number, fps: number, streakReady: boolean): number {
  const ladder = VISION_CONFIG.inputLadder as readonly number[];
  let idx = ladder.indexOf(current);
  if (idx < 0) {
    idx = 0;
  }
  if (!streakReady) {
    return ladder[idx]!;
  }
  if (fps < VISION_CONFIG.fpsLow && idx < ladder.length - 1) {
    return ladder[idx + 1]!;
  }
  if (fps > VISION_CONFIG.fpsHigh && idx > 0) {
    return ladder[idx - 1]!;
  }
  return ladder[idx]!;
}

/** Infer every Nth frame. Smaller rungs yield the main thread (1 / 2 / 3). */
export function inferStride(inputSize: number): number {
  const ladder = VISION_CONFIG.inputLadder as readonly number[];
  const idx = ladder.indexOf(inputSize);
  return (idx < 0 ? 0 : idx) + 1;
}

export function resampleChw(tensor: Float32Array, from: number, to: number): Float32Array {
  if (from === to) {
    return tensor;
  }
  const out = new Float32Array(3 * to * to);
  for (let c = 0; c < 3; c += 1) {
    const srcBase = c * from * from;
    const dstBase = c * to * to;
    for (let y = 0; y < to; y += 1) {
      const sy = Math.min(from - 1, Math.floor((y * from) / to));
      for (let x = 0; x < to; x += 1) {
        const sx = Math.min(from - 1, Math.floor((x * from) / to));
        out[dstBase + y * to + x] = tensor[srcBase + sy * from + sx]!;
      }
    }
  }
  return out;
}

/**
 * Letterbox at `requestedSize`, then nearest-resample to the fixed ONNX input.
 * Meta is rewritten into model space so box coordinates stay in the source frame.
 */
export function tensorForModel(
  source: ImageData,
  requestedSize: number,
  modelSize: number = VISION_CONFIG.modelInputSize,
): { tensor: Float32Array; meta: LetterboxMeta } {
  const { tensor, meta } = letterboxImageData(source, requestedSize);
  if (requestedSize === modelSize) {
    return { tensor, meta };
  }
  const factor = modelSize / requestedSize;
  return {
    tensor: resampleChw(tensor, requestedSize, modelSize),
    meta: {
      scale: meta.scale * factor,
      padX: meta.padX * factor,
      padY: meta.padY * factor,
      inputSize: modelSize,
    },
  };
}

export function parseYoloOutput(
  output: Float32Array,
  dims: readonly number[],
  meta: LetterboxMeta,
  scoreThresh: number = VISION_CONFIG.scoreThreshold,
  iouThresh: number = VISION_CONFIG.iouThreshold,
): Detection[] {
  // YOLOv8 typical: [1, 84, 8400] => transpose to [8400, 84]
  let rows: number;
  let cols: number;
  let data = output;

  if (dims.length === 3 && dims[1] < dims[2]) {
    // [1, 84, N]
    cols = dims[1];
    rows = dims[2];
    const transposed = new Float32Array(rows * cols);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        transposed[r * cols + c] = output[c * rows + r];
      }
    }
    data = transposed;
  } else if (dims.length === 3) {
    // [1, N, 84]
    rows = dims[1];
    cols = dims[2];
  } else {
    rows = Math.floor(output.length / 84);
    cols = 84;
  }

  const candidates: Detection[] = [];
  for (let i = 0; i < rows; i++) {
    const offset = i * cols;
    const cx = data[offset];
    const cy = data[offset + 1];
    const w = data[offset + 2];
    const h = data[offset + 3];

    let bestScore = 0;
    let bestClass = 0;
    for (let c = 4; c < cols; c++) {
      const score = data[offset + c];
      if (score > bestScore) {
        bestScore = score;
        bestClass = c - 4;
      }
    }
    if (bestScore < scoreThresh) {
      continue;
    }

    const x1 = (cx - w / 2 - meta.padX) / meta.scale;
    const y1 = (cy - h / 2 - meta.padY) / meta.scale;
    const x2 = (cx + w / 2 - meta.padX) / meta.scale;
    const y2 = (cy + h / 2 - meta.padY) / meta.scale;

    candidates.push({
      x1,
      y1,
      x2,
      y2,
      score: bestScore,
      classId: bestClass,
      label: COCO_LABELS[bestClass] ?? `class-${bestClass}`,
    });
  }

  return nms(candidates, iouThresh).slice(0, VISION_CONFIG.maxDetections);
}

/** COCO-17 pose skeleton edges (0-indexed). */
export const POSE_EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 4],
  [5, 6],
  [5, 7],
  [7, 9],
  [6, 8],
  [8, 10],
  [5, 11],
  [6, 12],
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
];

export interface PoseKeypoint {
  x: number;
  y: number;
  score: number;
}

export interface PoseDetection {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  score: number;
  keypoints: PoseKeypoint[];
}

export function parseYoloPoseOutput(
  output: Float32Array,
  dims: readonly number[],
  meta: LetterboxMeta,
  scoreThresh: number = VISION_CONFIG.scoreThreshold,
  iouThresh: number = VISION_CONFIG.iouThreshold,
  kptThresh: number = VISION_CONFIG.keypointThreshold,
): PoseDetection[] {
  // YOLOv8-pose typical: [1, 56, N] => 4 box + 1 score + 17*3 keypoints
  let rows: number;
  let cols: number;
  let data = output;

  if (dims.length === 3 && dims[1] < dims[2]) {
    cols = dims[1];
    rows = dims[2];
    const transposed = new Float32Array(rows * cols);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        transposed[r * cols + c] = output[c * rows + r];
      }
    }
    data = transposed;
  } else if (dims.length === 3) {
    rows = dims[1];
    cols = dims[2];
  } else {
    cols = 56;
    rows = Math.floor(output.length / cols);
  }

  const candidates: PoseDetection[] = [];
  for (let i = 0; i < rows; i++) {
    const offset = i * cols;
    const cx = data[offset];
    const cy = data[offset + 1];
    const w = data[offset + 2];
    const h = data[offset + 3];
    const score = data[offset + 4];
    if (score < scoreThresh) {
      continue;
    }
    const keypoints: PoseKeypoint[] = [];
    for (let k = 0; k < 17; k++) {
      const base = offset + 5 + k * 3;
      const kx = (data[base] - meta.padX) / meta.scale;
      const ky = (data[base + 1] - meta.padY) / meta.scale;
      const ks = data[base + 2];
      keypoints.push({ x: kx, y: ky, score: ks >= kptThresh ? ks : 0 });
    }
    candidates.push({
      x1: (cx - w / 2 - meta.padX) / meta.scale,
      y1: (cy - h / 2 - meta.padY) / meta.scale,
      x2: (cx + w / 2 - meta.padX) / meta.scale,
      y2: (cy + h / 2 - meta.padY) / meta.scale,
      score,
      keypoints,
    });
  }

  const asDet = candidates.map((c) => ({
    x1: c.x1,
    y1: c.y1,
    x2: c.x2,
    y2: c.y2,
    score: c.score,
    classId: 0,
    label: 'person',
  }));
  const kept = new Set(nms(asDet, iouThresh).map((d) => `${d.x1}|${d.y1}|${d.score}`));
  return candidates
    .filter((c) => kept.has(`${c.x1}|${c.y1}|${c.score}`))
    .slice(0, VISION_CONFIG.maxPoses);
}

export function iou(a: Detection, b: Detection): number {
  const x1 = Math.max(a.x1, b.x1);
  const y1 = Math.max(a.y1, b.y1);
  const x2 = Math.min(a.x2, b.x2);
  const y2 = Math.min(a.y2, b.y2);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const areaA = Math.max(0, a.x2 - a.x1) * Math.max(0, a.y2 - a.y1);
  const areaB = Math.max(0, b.x2 - b.x1) * Math.max(0, b.y2 - b.y1);
  return inter / (areaA + areaB - inter + 1e-6);
}

export function nms(dets: Detection[], iouThresh: number): Detection[] {
  const sorted = [...dets].sort((a, b) => b.score - a.score);
  const keep: Detection[] = [];
  for (const det of sorted) {
    if (keep.every((k) => iou(k, det) < iouThresh)) {
      keep.push(det);
    }
  }
  return keep;
}
