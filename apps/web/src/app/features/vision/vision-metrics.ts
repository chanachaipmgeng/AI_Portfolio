import { VISION_CONFIG } from './vision.config';

export function clampScore(raw: string | number | null, fallback: number = VISION_CONFIG.scoreThreshold): number {
  if (raw === null || raw === '') {
    return fallback;
  }
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) {
    return fallback;
  }
  const clamped = Math.min(VISION_CONFIG.scoreMax, Math.max(VISION_CONFIG.scoreMin, n));
  const step = VISION_CONFIG.scoreStep;
  return Number((Math.round(clamped / step) * step).toFixed(2));
}

/** Nearest-rank percentile. Empty input is 0. */
export function percentile(values: readonly number[], p: number): number {
  if (!values.length) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length) - 1;
  const idx = Math.min(sorted.length - 1, Math.max(0, rank));
  return sorted[idx]!;
}
