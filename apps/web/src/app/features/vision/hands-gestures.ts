/**
 * Pure MediaPipe Hands landmark heuristics (unit-testable, no DOM).
 * Landmark indices follow HandLandmarker 21-point topology.
 */

export interface HandLandmark {
  x: number;
  y: number;
  z?: number;
}

export type HandGestureKind = 'idle' | 'pinch' | 'palm' | 'drag';

/** Heuristic + optional MediaPipe GestureRecognizer canned names. */
export type GestureLabel =
  | HandGestureKind
  | 'none'
  | 'closed_fist'
  | 'open_palm'
  | 'pointing_up'
  | 'thumb_up'
  | 'thumb_down'
  | 'victory'
  | 'iloveyou';

export interface HandPreviewTransform {
  rotX: number;
  rotY: number;
  scale: number;
}

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [0, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [0, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [5, 9],
  [9, 13],
  [13, 17],
] as const;

const PINCH_ON = 0.055;
const PINCH_OFF = 0.085;
const SCALE_MIN = 0.55;
const SCALE_MAX = 2.4;

export function dist2d(a: HandLandmark, b: HandLandmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function palmCenter(landmarks: HandLandmark[]): HandLandmark | null {
  if (landmarks.length < 10) {
    return null;
  }
  const wrist = landmarks[0]!;
  const index = landmarks[5]!;
  const pinky = landmarks[17]!;
  return {
    x: (wrist.x + index.x + pinky.x) / 3,
    y: (wrist.y + index.y + pinky.y) / 3,
  };
}

/** Thumb tip (4) ↔ index tip (8) normalized distance. */
export function pinchDistance(landmarks: HandLandmark[]): number | null {
  if (landmarks.length < 9) {
    return null;
  }
  return dist2d(landmarks[4]!, landmarks[8]!);
}

export function isPinching(distance: number | null, wasPinching: boolean): boolean {
  if (distance == null) {
    return false;
  }
  return wasPinching ? distance < PINCH_OFF : distance < PINCH_ON;
}

/** Open palm: four fingertips far from wrist relative to palm size. */
export function isOpenPalm(landmarks: HandLandmark[]): boolean {
  if (landmarks.length < 21) {
    return false;
  }
  const wrist = landmarks[0]!;
  const mcp = landmarks[9]!;
  const palm = dist2d(wrist, mcp) || 0.12;
  const tips = [8, 12, 16, 20] as const;
  let extended = 0;
  for (const tip of tips) {
    if (dist2d(wrist, landmarks[tip]!) >= palm * 1.45) {
      extended += 1;
    }
  }
  const pinch = pinchDistance(landmarks);
  return extended >= 4 && (pinch == null || pinch > PINCH_OFF);
}

export function defaultHandTransform(): HandPreviewTransform {
  return { rotX: -12, rotY: 18, scale: 1 };
}

export interface GestureFrameInput {
  landmarks: HandLandmark[];
  prev: HandPreviewTransform;
  wasPinching: boolean;
  lastPinchDist: number | null;
  lastPalm: HandLandmark | null;
}

export interface GestureFrameResult {
  kind: HandGestureKind;
  transform: HandPreviewTransform;
  wasPinching: boolean;
  lastPinchDist: number | null;
  lastPalm: HandLandmark | null;
  /** Pinch distance ratio vs previous frame (<1 = fingers closer). */
  scaleRatio: number | null;
  /** Palm center delta in normalized image coords. */
  palmDelta: { dx: number; dy: number } | null;
}

/**
 * Update preview transform from one hand landmark frame.
 * Pinch distance change → zoom; free hand drag → rotate; open palm → reset.
 */
export function applyHandGesture(input: GestureFrameInput): GestureFrameResult {
  const { landmarks, prev } = input;
  let { wasPinching, lastPinchDist, lastPalm } = input;
  const pinch = pinchDistance(landmarks);
  const pinching = isPinching(pinch, wasPinching);
  const palm = palmCenter(landmarks);

  if (isOpenPalm(landmarks) && !pinching) {
    return {
      kind: 'palm',
      transform: defaultHandTransform(),
      wasPinching: false,
      lastPinchDist: null,
      lastPalm: palm,
      scaleRatio: null,
      palmDelta: null,
    };
  }

  let next: HandPreviewTransform = { ...prev };

  if (pinching && pinch != null) {
    let scaleRatio: number | null = null;
    if (wasPinching && lastPinchDist != null && lastPinchDist > 0) {
      scaleRatio = pinch / lastPinchDist;
      next = {
        ...next,
        scale: clamp(next.scale * (1 + (1 - scaleRatio) * 2.2), SCALE_MIN, SCALE_MAX),
      };
    }
    return {
      kind: 'pinch',
      transform: next,
      wasPinching: true,
      lastPinchDist: pinch,
      lastPalm: palm,
      scaleRatio,
      palmDelta: null,
    };
  }

  if (palm && lastPalm) {
    const dx = palm.x - lastPalm.x;
    const dy = palm.y - lastPalm.y;
    next = {
      ...next,
      rotY: clamp(next.rotY + dx * 220, -160, 160),
      rotX: clamp(next.rotX - dy * 180, -80, 80),
    };
    return {
      kind: 'drag',
      transform: next,
      wasPinching: false,
      lastPinchDist: null,
      lastPalm: palm,
      scaleRatio: null,
      palmDelta: { dx, dy },
    };
  }

  return {
    kind: 'idle',
    transform: next,
    wasPinching: false,
    lastPinchDist: null,
    lastPalm: palm,
    scaleRatio: null,
    palmDelta: null,
  };
}

/** Map MediaPipe GestureRecognizer category names onto our label union. */
export function mapCannedGesture(categoryName: string): GestureLabel {
  switch ((categoryName || '').trim()) {
    case 'Open_Palm':
      return 'open_palm';
    case 'Closed_Fist':
      return 'closed_fist';
    case 'Pointing_Up':
      return 'pointing_up';
    case 'Thumb_Up':
      return 'thumb_up';
    case 'Thumb_Down':
      return 'thumb_down';
    case 'Victory':
      return 'victory';
    case 'ILoveYou':
      return 'iloveyou';
    case 'None':
      return 'none';
    default:
      return 'none';
  }
}

/** Bridge / chat friendly kind derived from canned + heuristic. */
export function bridgeKindFromLabels(
  heuristic: HandGestureKind,
  canned: GestureLabel | null,
): GestureLabel {
  if (canned === 'open_palm') {
    return 'palm';
  }
  if (canned === 'closed_fist' && heuristic === 'idle') {
    return 'pinch';
  }
  if (canned && canned !== 'none') {
    return canned;
  }
  return heuristic;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
