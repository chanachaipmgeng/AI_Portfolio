import { Component, DestroyRef, HostListener, OnInit, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DOCUMENT } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import { AppLocale, LocaleService } from './core/locale.service';
import { ChatSessionService } from './core/chat-session.service';
import { ContrastService } from './core/contrast.service';
import { SiteContentService } from './core/site-content.service';
import { ThemeService } from './core/theme.service';
import { TranslatePipe } from './core/translate.pipe';
import { AskDockComponent } from './shared/ask-dock.component';
import { AppearancePanelComponent } from './shared/appearance-panel.component';
import { CommandPaletteComponent } from './shared/command-palette.component';
import { focusableWithin, trapTab } from './shared/focus-trap';
import { SHELL_ICONS } from './shared/icons';
import { MeshFieldComponent } from './shared/mesh-field.component';
import { MouseGlowComponent } from './shared/mouse-glow.component';
import { ToastHostComponent } from './shared/toast-host.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    TranslatePipe,
    CommandPaletteComponent,
    AppearancePanelComponent,
    ToastHostComponent,
    AskDockComponent,
    MeshFieldComponent,
    MouseGlowComponent,
    ...SHELL_ICONS,
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent implements OnInit {
  readonly site = inject(SiteContentService);
  readonly brand = this.site.brand;
  readonly navOpen = signal(false);
  readonly fabNearFooter = signal(false);
  readonly locale = inject(LocaleService);
  readonly theme = inject(ThemeService);
  private readonly contrast = inject(ContrastService);
  readonly chatSession = inject(ChatSessionService);
  readonly palette = viewChild(CommandPaletteComponent);

  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private footerObserver: IntersectionObserver | null = null;

  readonly showAskAi = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => this.askAiVisible(this.currentPath())),
      startWith(this.askAiVisible(this.currentPath())),
    ),
    { initialValue: false },
  );

  /** Hide public header/footer on the entire /admin surface (login + CMS). */
  readonly showPublicChrome = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => this.publicChromeVisible(this.router.url)),
      startWith(this.publicChromeVisible(this.router.url)),
    ),
    { initialValue: true },
  );

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.closeNav();
        if (!this.askAiVisible(this.currentPath())) {
          this.chatSession.closeDock(false);
        }
        queueMicrotask(() => this.observeFooter());
      });
  }

  openAskDock(event?: Event): void {
    this.chatSession.openDock(event?.currentTarget as HTMLElement | null);
  }

  ngOnInit(): void {
    this.theme.init();
    this.contrast.init();
    this.site.ensureContact();
    this.watchFab();
  }

  setLocale(next: AppLocale): void {
    this.locale.setLocale(next);
  }

  toggleNav(): void {
    const next = !this.navOpen();
    this.navOpen.set(next);
    this.syncDrawer(next, !next);
  }

  closeNav(restore = false): void {
    if (!this.navOpen()) {
      return;
    }
    this.navOpen.set(false);
    this.syncDrawer(false, restore);
  }

  @HostListener('document:keydown.escape')
  onDocumentEscape(): void {
    if (this.navOpen() && this.isMobile()) {
      this.closeNav(true);
    }
  }

  onDrawerKey(event: KeyboardEvent): void {
    if (!this.navOpen() || !this.isMobile()) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeNav(true);
      return;
    }
    const nav = event.currentTarget as HTMLElement;
    trapTab(event, nav);
  }

  openPalette(): void {
    this.palette()?.toggle();
  }

  onExploreToggle(event: Event): void {
    const details = event.target as HTMLDetailsElement | null;
    if (details?.open && this.isMobile()) {
      this.navOpen.set(true);
      this.syncDrawer(true, false);
    }
  }

  toggleTheme(): void {
    this.theme.toggle();
  }

  cycleTheme(): void {
    this.theme.cycle();
  }

  /** Ask FAB + dock on every public page; Admin keeps its own chrome. */
  private askAiVisible(path: string): boolean {
    return !path.startsWith('/admin');
  }

  /** Browser path wins on first paint, before the router URL catches up. */
  private currentPath(): string {
    const routed = (this.router.url || '/').split('?')[0]?.split('#')[0] || '/';
    const located = this.document.location?.pathname || '/';
    if ((routed === '/' || routed === '') && located !== '/') {
      return located;
    }
    return routed || located;
  }

  private watchFab(): void {
    this.footerObserver = new IntersectionObserver(
      (entries) => {
        this.fabNearFooter.set(entries.some((entry) => entry.isIntersecting));
      },
      { rootMargin: '0px 0px 40px 0px', threshold: 0 },
    );
    this.destroyRef.onDestroy(() => this.footerObserver?.disconnect());
    queueMicrotask(() => this.observeFooter());
  }

  private isMobile(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(max-width: 719px)').matches;
  }

  private syncDrawer(open: boolean, restoreFocus: boolean): void {
    const lock = open && this.isMobile();
    this.document.body.style.overflow = lock ? 'hidden' : '';
    if (lock) {
      requestAnimationFrame(() => {
        const nav = this.document.getElementById('primary-nav');
        const first = nav ? focusableWithin(nav)[0] : undefined;
        first?.focus();
      });
      return;
    }
    if (restoreFocus) {
      queueMicrotask(() => this.document.querySelector<HTMLElement>('.nav-toggle')?.focus());
    }
  }

  private observeFooter(): void {
    const observer = this.footerObserver;
    if (!observer) {
      return;
    }
    observer.disconnect();
    const footer = this.document.querySelector('.site-footer');
    if (footer) {
      observer.observe(footer);
    } else {
      this.fabNearFooter.set(false);
    }
  }

  private publicChromeVisible(url: string): boolean {
    const path = url.split('?')[0] ?? url;
    return !path.startsWith('/admin');
  }
}
