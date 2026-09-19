import { clampScore, percentile } from './vision-metrics';

describe('clampScore', () => {
  it('snaps to the score step and clamps the range', () => {
    expect(clampScore('0.37')).toBe(0.35);
    expect(clampScore(0.02)).toBe(0.05);
    expect(clampScore(2)).toBe(0.9);
  });

  it('falls back when the query value is missing', () => {
    expect(clampScore(null)).toBe(0.35);
    expect(clampScore('nope', 0.5)).toBe(0.5);
  });
});

describe('percentile', () => {
  it('returns nearest-rank p50 and p95', () => {
    const values = [10, 20, 30, 40];
    expect(percentile(values, 50)).toBe(20);
    expect(percentile(values, 95)).toBe(40);
  });

  it('is 0 for an empty sample', () => {
    expect(percentile([], 50)).toBe(0);
  });
});
