/** Pure helpers: hex → derived accent palette (shared by ThemeService + resume.html logic). */

export type AppearanceStyle = 'modern' | 'simple' | 'luxe';

export const STYLE_KEY = 'ai-portfolio-style';
export const ACCENT_KEY = 'ai-portfolio-accent';

export const DEFAULT_ACCENTS: Record<AppearanceStyle, { light: string; dark: string }> = {
  modern: { light: '#4f5ef7', dark: '#4f5ef7' },
  simple: { light: '#2563eb', dark: '#60a5fa' },
  luxe: { light: '#1a3cff', dark: '#5b8cff' },
};

export interface DerivedPalette {
  accent: string;
  accentDeep: string;
  accentIce: string;
  accentSoft: string;
  bg1Tint: string;
  glow: string;
}

export function normalizeHex(input: string): string | null {
  const raw = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    const [r, g, b] = raw.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    return `#${raw.toLowerCase()}`;
  }
  return null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const n = normalizeHex(hex);
  if (!n) {
    return null;
  }
  return {
    r: Number.parseInt(n.slice(1, 3), 16),
    g: Number.parseInt(n.slice(3, 5), 16),
    b: Number.parseInt(n.slice(5, 7), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) {
    return { h: 0, s: 0, l };
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  } else if (max === gn) {
    h = ((bn - rn) / d + 2) / 6;
  } else {
    h = ((rn - gn) / d + 4) / 6;
  }
  return { h: h * 360, s, l };
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const hh = ((h % 360) + 360) % 360;
  if (s === 0) {
    const v = l * 255;
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hk = hh / 360;
  const t = (n: number) => {
    let tr = n;
    if (tr < 0) tr += 1;
    if (tr > 1) tr -= 1;
    if (tr < 1 / 6) return p + (q - p) * 6 * tr;
    if (tr < 1 / 2) return q;
    if (tr < 2 / 3) return p + (q - p) * (2 / 3 - tr) * 6;
    return p;
  };
  return { r: t(hk + 1 / 3) * 255, g: t(hk) * 255, b: t(hk - 1 / 3) * 255 };
}

function shiftLightness(hex: string, delta: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) {
    return hex;
  }
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const next = hslToRgb(hsl.h, hsl.s, Math.max(0.08, Math.min(0.92, hsl.l + delta)));
  return rgbToHex(next.r, next.g, next.b);
}

/** Build accent / deep / ice / soft / tint tokens from a seed hex. */
export function derivePalette(seedHex: string, mode: 'light' | 'dark'): DerivedPalette | null {
  const accent = normalizeHex(seedHex);
  if (!accent) {
    return null;
  }
  const rgb = hexToRgb(accent);
  if (!rgb) {
    return null;
  }
  const accentDeep = mode === 'light' ? shiftLightness(accent, -0.12) : shiftLightness(accent, -0.18);
  const accentIce = mode === 'light' ? shiftLightness(accent, 0.22) : shiftLightness(accent, 0.18);
  const softAlpha = mode === 'light' ? 0.12 : 0.18;
  const accentSoft = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${softAlpha})`;
  const tintAlpha = mode === 'light' ? 0.14 : 0.2;
  const bg1Tint = `color-mix(in srgb, ${accent} ${Math.round(tintAlpha * 100)}%, ${mode === 'light' ? '#eef1ff' : '#020308'})`;
  const glow = `0 0 ${mode === 'light' ? 32 : 42}px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${mode === 'light' ? 0.12 : 0.2})`;
  return { accent, accentDeep, accentIce, accentSoft, bg1Tint, glow };
}

export function parseAppearanceStyle(raw: string | null): AppearanceStyle {
  if (raw === 'simple' || raw === 'luxe' || raw === 'modern') {
    return raw;
  }
  return 'modern';
}
