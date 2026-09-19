import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export type AppTheme = 'light' | 'dark';
export type ThemePreference = 'system' | 'light' | 'dark';

const THEME_KEY = 'ai-portfolio-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly preference = signal<ThemePreference>('system');
  readonly theme = signal<AppTheme>('light');
  private media: MediaQueryList | null = null;
  private readonly onScheme = (): void => {
    if (this.preference() === 'system') {
      this.applyResolved(this.systemTheme());
    }
  };

  init(): void {
    let preference: ThemePreference = 'system';
    try {
      const stored = localStorage.getItem(THEME_KEY);
      if (stored === 'dark' || stored === 'light' || stored === 'system') {
        preference = stored;
      }
    } catch {
      /* ignore */
    }
    this.media = globalThis.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
    this.media?.addEventListener?.('change', this.onScheme);
    this.preference.set(preference);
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

  private setPreference(next: ThemePreference): void {
    this.preference.set(next);
    this.applyResolved(next === 'system' ? this.systemTheme() : next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* ignore */
    }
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
    const meta = this.document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', next === 'dark' ? '#0c1218' : '#f7f4ef');
    }
  }
}
