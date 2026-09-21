import {
  applyHandGesture,
  bridgeKindFromLabels,
  defaultHandTransform,
  isOpenPalm,
  isPinching,
  mapCannedGesture,
  pinchDistance,
  type HandLandmark,
} from './hands-gestures';

function lm(x: number, y: number): HandLandmark {
  return { x, y };
}

/** Minimal open-palm skeleton: wrist at origin, tips far out. */
function openPalmLandmarks(): HandLandmark[] {
  const pts: HandLandmark[] = Array.from({ length: 21 }, () => lm(0, 0));
  pts[0] = lm(0.5, 0.7);
  pts[5] = lm(0.4, 0.55);
  pts[9] = lm(0.5, 0.52);
  pts[13] = lm(0.58, 0.55);
  pts[17] = lm(0.65, 0.58);
  pts[4] = lm(0.32, 0.45);
  pts[8] = lm(0.38, 0.25);
  pts[12] = lm(0.5, 0.2);
  pts[16] = lm(0.6, 0.25);
  pts[20] = lm(0.7, 0.32);
  return pts;
}

function pinchLandmarks(dist = 0.04): HandLandmark[] {
  const pts = openPalmLandmarks();
  pts[4] = lm(0.48, 0.45);
  pts[8] = lm(0.48 + dist, 0.45);
  // Collapse other tips so palm heuristic fails
  pts[12] = lm(0.5, 0.5);
  pts[16] = lm(0.52, 0.52);
  pts[20] = lm(0.54, 0.54);
  return pts;
}

describe('hands-gestures', () => {
  it('detects pinch with hysteresis', () => {
    expect(isPinching(0.04, false)).toBeTrue();
    expect(isPinching(0.07, false)).toBeFalse();
    expect(isPinching(0.07, true)).toBeTrue();
    expect(isPinching(0.09, true)).toBeFalse();
    expect(pinchDistance(pinchLandmarks(0.04))).toBeCloseTo(0.04, 3);
  });

  it('detects open palm when tips are extended', () => {
    expect(isOpenPalm(openPalmLandmarks())).toBeTrue();
    expect(isOpenPalm(pinchLandmarks())).toBeFalse();
  });

  it('resets transform on open palm and zooms on pinch', () => {
    const palm = applyHandGesture({
      landmarks: openPalmLandmarks(),
      prev: { rotX: 40, rotY: -30, scale: 1.8 },
      wasPinching: false,
      lastPinchDist: null,
      lastPalm: null,
    });
    expect(palm.kind).toBe('palm');
    expect(palm.transform).toEqual(defaultHandTransform());

    const pinchA = applyHandGesture({
      landmarks: pinchLandmarks(0.05),
      prev: defaultHandTransform(),
      wasPinching: false,
      lastPinchDist: null,
      lastPalm: null,
    });
    expect(pinchA.kind).toBe('pinch');

    const pinchB = applyHandGesture({
      landmarks: pinchLandmarks(0.03),
      prev: pinchA.transform,
      wasPinching: true,
      lastPinchDist: 0.05,
      lastPalm: pinchA.lastPalm,
    });
    expect(pinchB.kind).toBe('pinch');
    expect(pinchB.transform.scale).toBeGreaterThan(pinchA.transform.scale);
    expect(pinchB.scaleRatio).toBeCloseTo(0.6, 2);
  });

  it('maps GestureRecognizer canned labels', () => {
    expect(mapCannedGesture('Open_Palm')).toBe('open_palm');
    expect(mapCannedGesture('Victory')).toBe('victory');
    expect(mapCannedGesture('unknown')).toBe('none');
  });

  it('prefers canned open palm on the bridge', () => {
    expect(bridgeKindFromLabels('idle', 'open_palm')).toBe('palm');
    expect(bridgeKindFromLabels('idle', 'closed_fist')).toBe('pinch');
    expect(bridgeKindFromLabels('drag', 'none')).toBe('drag');
  });
});
