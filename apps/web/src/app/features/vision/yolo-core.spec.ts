import { VISION_CONFIG } from './vision.config';
import {
  Detection,
  LetterboxMeta,
  inferStride,
  iou,
  letterboxImageData,
  nextInputSize,
  nms,
  parseYoloOutput,
  parseYoloPoseOutput,
  resampleChw,
  tensorForModel,
} from './yolo-core';

/**
 * Build a `[1, cols, rows]` channel-major tensor (the YOLOv8 export layout).
 * Pads with zero rows so rows > cols, matching real exports (8400 anchors) and
 * the layout heuristic in the parser; zero rows fall under the score floor.
 */
function channelMajor(rowsData: number[][], cols: number): { data: Float32Array; dims: number[] } {
  const rows = Math.max(rowsData.length, cols + 1);
  const data = new Float32Array(cols * rows);
  rowsData.forEach((row, r) => {
    row.forEach((v, c) => {
      data[c * rows + r] = v;
    });
  });
  return { data, dims: [1, cols, rows] };
}

function detRow(cx: number, cy: number, w: number, h: number, classId: number, score: number): number[] {
  const row = new Array<number>(84).fill(0);
  row[0] = cx;
  row[1] = cy;
  row[2] = w;
  row[3] = h;
  row[4 + classId] = score;
  return row;
}

function poseRow(cx: number, cy: number, w: number, h: number, score: number, kptScore: number): number[] {
  const row = [cx, cy, w, h, score];
  for (let k = 0; k < 17; k += 1) {
    row.push(cx + k, cy + k, kptScore);
  }
  return row;
}

const identity: LetterboxMeta = { scale: 1, padX: 0, padY: 0, inputSize: 640 };

describe('letterboxImageData', () => {
  it('scales the longer edge to inputSize and centers with padding', () => {
    const image = new ImageData(400, 200);
    const { tensor, meta } = letterboxImageData(image, 640);
    expect(meta.scale).toBeCloseTo(1.6, 5);
    expect(meta.padX).toBe(0);
    expect(meta.padY).toBe(160);
    expect(meta.inputSize).toBe(640);
    expect(tensor.length).toBe(3 * 640 * 640);
  });

  it('writes CHW planes normalized to 0..1', () => {
    const image = new ImageData(2, 2);
    // Solid red pixels.
    for (let i = 0; i < image.data.length; i += 4) {
      image.data[i] = 255;
      image.data[i + 3] = 255;
    }
    const size = 4;
    const { tensor, meta } = letterboxImageData(image, size);
    const plane = size * size;
    // Square source fills the whole square target: pad 0, scale 2. Sample the center pixel.
    expect(meta.padX).toBe(0);
    expect(meta.padY).toBe(0);
    const idx = 1 * size + 1;
    expect(tensor[idx]).toBeGreaterThan(0.9);
    expect(tensor[idx + plane]).toBeLessThan(0.1);
    expect(tensor[idx + 2 * plane]).toBeLessThan(0.1);
  });
});

describe('iou / nms', () => {
  const box = (x1: number, y1: number, x2: number, y2: number, score: number): Detection => ({
    x1,
    y1,
    x2,
    y2,
    score,
    classId: 0,
    label: 'person',
  });

  it('computes IoU for overlapping and disjoint boxes', () => {
    expect(iou(box(0, 0, 10, 10, 1), box(0, 0, 10, 10, 1))).toBeCloseTo(1, 5);
    expect(iou(box(0, 0, 10, 10, 1), box(5, 0, 15, 10, 1))).toBeCloseTo(1 / 3, 5);
    expect(iou(box(0, 0, 10, 10, 1), box(20, 20, 30, 30, 1))).toBe(0);
  });

  it('keeps the highest-scoring box among overlaps and all disjoint boxes', () => {
    const kept = nms(
      [box(0, 0, 10, 10, 0.6), box(1, 1, 11, 11, 0.9), box(50, 50, 60, 60, 0.5)],
      VISION_CONFIG.iouThreshold,
    );
    expect(kept.length).toBe(2);
    expect(kept[0].score).toBe(0.9);
    expect(kept[1].score).toBe(0.5);
  });
});

describe('parseYoloOutput', () => {
  it('drops rows under the score threshold and maps class ids to COCO labels', () => {
    const { data, dims } = channelMajor(
      [detRow(100, 100, 50, 50, 0, 0.9), detRow(300, 300, 40, 40, 2, 0.8), detRow(500, 500, 40, 40, 5, 0.1)],
      84,
    );
    const out = parseYoloOutput(data, dims, identity);
    expect(out.length).toBe(2);
    expect(out[0].label).toBe('person');
    expect(out[1].label).toBe('car');
    expect(out[0].x1).toBeCloseTo(75, 5);
    expect(out[0].y2).toBeCloseTo(125, 5);
  });

  it('un-letterboxes with scale and padding', () => {
    const meta: LetterboxMeta = { scale: 0.5, padX: 20, padY: 0, inputSize: 640 };
    const { data, dims } = channelMajor([detRow(120, 100, 40, 60, 0, 0.9)], 84);
    const [det] = parseYoloOutput(data, dims, meta);
    // x1 = (120 - 20 - 20) / 0.5 = 160 ; x2 = (120 + 20 - 20) / 0.5 = 240
    expect(det.x1).toBeCloseTo(160, 5);
    expect(det.x2).toBeCloseTo(240, 5);
    // y1 = (100 - 30) / 0.5 = 140 ; y2 = 260
    expect(det.y1).toBeCloseTo(140, 5);
    expect(det.y2).toBeCloseTo(260, 5);
  });

  it('suppresses duplicate boxes with NMS', () => {
    const { data, dims } = channelMajor(
      [detRow(100, 100, 50, 50, 0, 0.9), detRow(102, 102, 50, 50, 0, 0.7)],
      84,
    );
    const out = parseYoloOutput(data, dims, identity);
    expect(out.length).toBe(1);
    expect(out[0].score).toBeCloseTo(0.9, 5);
  });
});

describe('parseYoloPoseOutput', () => {
  it('parses 17 keypoints and zeroes low-confidence ones', () => {
    const { data, dims } = channelMajor([poseRow(200, 200, 80, 160, 0.9, 0.2)], 56);
    const [pose] = parseYoloPoseOutput(data, dims, identity);
    expect(pose.keypoints.length).toBe(17);
    expect(pose.keypoints.every((k) => k.score === 0)).toBeTrue();
    expect(pose.x1).toBeCloseTo(160, 5);
    expect(pose.y2).toBeCloseTo(280, 5);
  });

  it('keeps keypoint scores at or above the threshold', () => {
    const { data, dims } = channelMajor([poseRow(200, 200, 80, 160, 0.9, 0.8)], 56);
    const [pose] = parseYoloPoseOutput(data, dims, identity);
    expect(pose.keypoints[3].x).toBeCloseTo(203, 5);
    expect(pose.keypoints[3].score).toBeCloseTo(0.8, 5);
  });

  it('applies NMS across overlapping persons', () => {
    const { data, dims } = channelMajor(
      [poseRow(200, 200, 80, 160, 0.9, 0.8), poseRow(204, 204, 80, 160, 0.6, 0.8), poseRow(500, 200, 80, 160, 0.7, 0.8)],
      56,
    );
    const poses = parseYoloPoseOutput(data, dims, identity);
    expect(poses.length).toBe(2);
    const scores = poses.map((p) => p.score).sort((a, b) => a - b);
    expect(scores[0]).toBeCloseTo(0.7, 5);
    expect(scores[1]).toBeCloseTo(0.9, 5);
  });
});

describe('input ladder', () => {
  it('steps down only after a low-FPS streak', () => {
    expect(nextInputSize(640, 8, false)).toBe(640);
    expect(nextInputSize(640, 8, true)).toBe(480);
    expect(nextInputSize(480, 8, true)).toBe(384);
    expect(nextInputSize(384, 8, true)).toBe(384);
  });

  it('steps up only after a high-FPS streak', () => {
    expect(nextInputSize(384, 30, false)).toBe(384);
    expect(nextInputSize(384, 30, true)).toBe(480);
    expect(nextInputSize(480, 30, true)).toBe(640);
    expect(nextInputSize(640, 18, true)).toBe(640);
  });

  it('widens infer stride as the rung drops', () => {
    expect(inferStride(640)).toBe(1);
    expect(inferStride(480)).toBe(2);
    expect(inferStride(384)).toBe(3);
  });
});

describe('tensorForModel', () => {
  it('resamples a smaller letterbox back to the fixed ONNX size', () => {
    const source = new ImageData(new Uint8ClampedArray(2 * 2 * 4).fill(255), 2, 2);
    const requested = 4;
    const model = 8;
    const direct = resampleChw(new Float32Array(3 * requested * requested).fill(0.25), requested, model);
    expect(direct.length).toBe(3 * model * model);
    const { tensor, meta } = tensorForModel(source, requested, model);
    expect(tensor.length).toBe(3 * model * model);
    expect(meta.inputSize).toBe(model);
    expect(meta.scale).toBeGreaterThan(0);
  });

  it('keeps the 640 tensor when the rung already matches the model', () => {
    const source = new ImageData(new Uint8ClampedArray(8 * 8 * 4).fill(10), 8, 8);
    const { tensor, meta } = tensorForModel(source, VISION_CONFIG.modelInputSize);
    expect(tensor.length).toBe(3 * VISION_CONFIG.modelInputSize * VISION_CONFIG.modelInputSize);
    expect(meta.inputSize).toBe(VISION_CONFIG.modelInputSize);
  });
});
