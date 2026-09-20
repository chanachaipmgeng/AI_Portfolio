import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

import {
  ACCENT_KEY,
  AppearanceStyle,
  DEFAULT_ACCENTS,
  STYLE_KEY,
  derivePalette,
  normalizeHex,
  parseAppearanceStyle,
} from './theme-palette';

export type AppTheme = 'light' | 'dark';
export type ThemePreference = 'system' | 'light' | 'dark';

const THEME_KEY = 'ai-portfolio-theme';

const ACCENT_VARS = [
  '--accent',
  '--accent-deep',
  '--accent-ice',
  '--accent-soft',
  '--bg-1',
  '--glow',
] as const;

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly preference = signal<ThemePreference>('system');
  readonly theme = signal<AppTheme>('light');
  readonly style = signal<AppearanceStyle>('modern');
  /** Custom accent hex, or null when using style defaults. */
  readonly accent = signal<string | null>(null);
  readonly panelOpen = signal(false);

  private media: MediaQueryList | null = null;
  private readonly onScheme = (): void => {
    if (this.preference() === 'system') {
      this.applyResolved(this.systemTheme());
    }
  };

  init(): void {
    let preference: ThemePreference = 'system';
    let style: AppearanceStyle = 'modern';
    let accent: string | null = null;
    try {
      const stored = localStorage.getItem(THEME_KEY);
      if (stored === 'dark' || stored === 'light' || stored === 'system') {
        preference = stored;
      }
      style = parseAppearanceStyle(localStorage.getItem(STYLE_KEY));
      const storedAccent = localStorage.getItem(ACCENT_KEY);
      accent = storedAccent ? normalizeHex(storedAccent) : null;
    } catch {
      /* ignore */
    }
    this.media = globalThis.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
    this.media?.addEventListener?.('change', this.onScheme);
    this.preference.set(preference);
    this.style.set(style);
    this.accent.set(accent);
    this.applyStyleAttr();
    this.applyResolved(preference === 'system' ? this.systemTheme() : preference);
  }

  cycle(): void {
    const order: ThemePreference[] = ['system', 'light', 'dark'];
    const next = order[(order.indexOf(this.preference()) + 1) % order.length] ?? 'system';
    this.setPreference(next);
  }

  toggle(): void {
    this.setPreference(this.theme() === 'dark' ? 'light' : 'dark');
  }

  setTheme(next: AppTheme): void {
    this.setPreference(next);
  }

  setPreference(next: ThemePreference): void {
    this.preference.set(next);
    this.applyResolved(next === 'system' ? this.systemTheme() : next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* ignore */
    }
  }

  setStyle(next: AppearanceStyle): void {
    this.style.set(next);
    this.applyStyleAttr();
    this.applyAccentVars();
    try {
      localStorage.setItem(STYLE_KEY, next);
    } catch {
      /* ignore */
    }
  }

  setAccent(raw: string | null): void {
    const hex = raw ? normalizeHex(raw) : null;
    this.accent.set(hex);
    this.applyAccentVars();
    try {
      if (hex) {
        localStorage.setItem(ACCENT_KEY, hex);
      } else {
        localStorage.removeItem(ACCENT_KEY);
      }
    } catch {
      /* ignore */
    }
  }

  /** Clear custom accent (keep style + lighting). */
  resetAccent(): void {
    this.setAccent(null);
  }

  /** Reset style to modern and clear custom accent. */
  resetAppearance(): void {
    this.setStyle('modern');
    this.setAccent(null);
  }

  openPanel(): void {
    this.panelOpen.set(true);
  }

  closePanel(): void {
    this.panelOpen.set(false);
  }

  togglePanel(): void {
    this.panelOpen.update((v) => !v);
  }

  /** Re-apply accent after contrast toggle (high contrast clears inline accent vars). */
  refreshAppearance(): void {
    this.applyStyleAttr();
    this.applyAccentVars();
    this.syncThemeColorMeta();
  }

  defaultAccentFor(style: AppearanceStyle = this.style(), mode: AppTheme = this.theme()): string {
    return DEFAULT_ACCENTS[style][mode];
  }

  /** Preview swatches for the open panel (always derived from effective accent). */
  previewPalette(): ReturnType<typeof derivePalette> {
    const seed = this.accent() ?? this.defaultAccentFor();
    return derivePalette(seed, this.theme());
  }

  private systemTheme(): AppTheme {
    return this.media?.matches ? 'dark' : 'light';
  }

  private applyResolved(next: AppTheme): void {
    this.theme.set(next);
    const root = this.document.documentElement;
    root.dataset['theme'] = next;
    root.dataset['themePreference'] = this.preference();
    root.style.colorScheme = next;
    this.applyAccentVars();
    this.syncThemeColorMeta();
  }

  private applyStyleAttr(): void {
    this.document.documentElement.dataset['style'] = this.style();
  }

  private highContrast(): boolean {
    return this.document.documentElement.dataset['contrast'] === 'high';
  }

  private applyAccentVars(): void {
    const root = this.document.documentElement;
    if (this.highContrast() || !this.accent()) {
      for (const key of ACCENT_VARS) {
        root.style.removeProperty(key);
      }
      return;
    }
    const palette = derivePalette(this.accent()!, this.theme());
    if (!palette) {
      for (const key of ACCENT_VARS) {
        root.style.removeProperty(key);
      }
      return;
    }
    root.style.setProperty('--accent', palette.accent);
    root.style.setProperty('--accent-deep', palette.accentDeep);
    root.style.setProperty('--accent-ice', palette.accentIce);
    root.style.setProperty('--accent-soft', palette.accentSoft);
    root.style.setProperty('--bg-1', palette.bg1Tint);
    root.style.setProperty('--glow', palette.glow);
  }

  private syncThemeColorMeta(): void {
    const meta = this.document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      return;
    }
    const surface =
      getComputedStyle(this.document.documentElement).getPropertyValue('--surface').trim() ||
      (this.theme() === 'dark' ? '#030a24' : '#f3f7ff');
    meta.setAttribute('content', surface);
  }
}
