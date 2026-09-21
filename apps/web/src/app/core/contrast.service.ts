import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

import { ThemeService } from './theme.service';

const CONTRAST_KEY = 'ai-portfolio-contrast';

@Injectable({ providedIn: 'root' })
export class ContrastService {
  private readonly document = inject(DOCUMENT);
  private readonly theme = inject(ThemeService);
  readonly highContrast = signal(false);

  init(): void {
    try {
      this.apply(localStorage.getItem(CONTRAST_KEY) === 'high');
    } catch {
      this.apply(false);
    }
  }

  toggle(): void {
    this.apply(!this.highContrast());
  }

  set(on: boolean): void {
    this.apply(on);
  }

  private apply(on: boolean): void {
    this.highContrast.set(on);
    const root = this.document.documentElement;
    if (on) {
      root.dataset['contrast'] = 'high';
    } else {
      delete root.dataset['contrast'];
    }
    try {
      localStorage.setItem(CONTRAST_KEY, on ? 'high' : 'default');
    } catch {
      /* ignore */
    }
    this.theme.refreshAppearance();
  }
}
