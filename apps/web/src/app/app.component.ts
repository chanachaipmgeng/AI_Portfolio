import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DOCUMENT } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import { AppLocale, LocaleService } from './core/locale.service';
import { TranslatePipe } from './core/translate.pipe';

const CONTRAST_KEY = 'ai-portfolio-contrast';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent implements OnInit {
  readonly brand = 'AI Portfolio';
  readonly highContrast = signal(false);
  readonly navOpen = signal(false);
  readonly locale = inject(LocaleService);

  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  /** Hide on chat (already there) and admin CMS. */
  readonly showAskAi = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => this.askAiVisible(this.router.url)),
      startWith(this.askAiVisible(this.router.url)),
    ),
    { initialValue: true },
  );

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.closeNav());
  }

  ngOnInit(): void {
    try {
      const stored = localStorage.getItem(CONTRAST_KEY) === 'high';
      this.applyContrast(stored);
    } catch {
      this.applyContrast(false);
    }
  }

  setLocale(next: AppLocale): void {
    this.locale.setLocale(next);
  }

  toggleNav(): void {
    this.navOpen.update((open) => !open);
  }

  closeNav(): void {
    this.navOpen.set(false);
  }

  toggleContrast(): void {
    this.applyContrast(!this.highContrast());
  }

  private applyContrast(on: boolean): void {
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
  }

  private askAiVisible(url: string): boolean {
    const path = url.split('?')[0] ?? url;
    return !path.startsWith('/chat') && !path.startsWith('/admin');
  }
}
