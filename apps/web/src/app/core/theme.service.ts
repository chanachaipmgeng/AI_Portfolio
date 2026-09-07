import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export type AppTheme = 'light' | 'dark';

const THEME_KEY = 'ai-portfolio-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly theme = signal<AppTheme>('light');

  init(): void {
    let next: AppTheme = 'light';
    try {
      const stored = localStorage.getItem(THEME_KEY);
      if (stored === 'dark' || stored === 'light') {
        next = stored;
      } else if (globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches) {
        next = 'dark';
      }
    } catch {
      /* ignore */
    }
    this.apply(next);
  }

  toggle(): void {
    this.apply(this.theme() === 'dark' ? 'light' : 'dark');
  }

  setTheme(next: AppTheme): void {
    this.apply(next);
  }

  private apply(next: AppTheme): void {
    this.theme.set(next);
    const root = this.document.documentElement;
    root.dataset['theme'] = next;
    root.style.colorScheme = next;
    const meta = this.document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', next === 'dark' ? '#0c1218' : '#f7f4ef');
    }
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* ignore */
    }
  }
}
