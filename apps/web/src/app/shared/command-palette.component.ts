import { Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { ChatSessionService } from '../core/chat-session.service';

import { ContrastService } from '../core/contrast.service';
import { LocaleService } from '../core/locale.service';
import { ProjectsApi } from '../core/projects.api';
import { SiteContentService } from '../core/site-content.service';
import { ThemeService } from '../core/theme.service';
import { TranslatePipe } from '../core/translate.pipe';
import { ProjectSummary } from '../data/project.models';
import { trapTab } from './focus-trap';
import { PALETTE_ICONS } from './icons';
import { ToastService } from './toast.service';

interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  icon?: 'folderKanban' | 'user' | 'sparkles' | 'waypoints' | 'scanEye' | 'mail' | 'palette' | 'sun';
  run: () => void;
}

interface PaletteSection {
  id: string;
  label: string;
  items: PaletteItem[];
}

function fuzzy(query: string, text: string): boolean {
  const needle = query.toLowerCase().replace(/\s+/g, '');
  if (!needle) {
    return true;
  }
  const hay = text.toLowerCase();
  let index = 0;
  for (const char of hay) {
    if (char === needle[index]) {
      index += 1;
    }
    if (index === needle.length) {
      return true;
    }
  }
  return false;
}

@Component({
  selector: 'app-command-palette',
  standalone: true,
  imports: [TranslatePipe, ...PALETTE_ICONS],
  templateUrl: './command-palette.component.html',
  styleUrl: './command-palette.component.scss',
})
export class CommandPaletteComponent {
  readonly locale = inject(LocaleService);
  private readonly router = inject(Router);
  private readonly chatSession = inject(ChatSessionService);
  private readonly projectsApi = inject(ProjectsApi);
  private readonly theme = inject(ThemeService);
  private readonly contrast = inject(ContrastService);
  private readonly toast = inject(ToastService);
  private readonly site = inject(SiteContentService);

  readonly open = signal(false);
  readonly query = signal('');
  readonly active = signal(0);
  readonly projects = signal<ProjectSummary[]>([]);
  private loaded = false;
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('queryInput');

  readonly sections = computed<PaletteSection[]>(() => {
    this.locale.locale();
    const q = this.query().trim();
    const pages: PaletteItem[] = this.site.palettePages
      .filter((page) => fuzzy(q, this.locale.t(page.key)))
      .map((page) => ({
        id: `page-${page.id}`,
        label: this.locale.t(page.key),
        icon: page.icon,
        run: () => this.go(page.path, page.fragment),
      }));
    const cases: PaletteItem[] = this.projects()
      .filter((project) =>
        fuzzy(q, `${project.title} ${project.category ?? ''} ${(project.skillNames ?? []).join(' ')}`),
      )
      .slice(0, 8)
      .map((project) => ({
        id: `case-${project.slug}`,
        label: project.title,
        hint: project.category ?? undefined,
        icon: 'folderKanban' as const,
        run: () => this.go(`/work/${project.slug}`),
      }));
    const actions: PaletteItem[] = [
      {
        id: 'appearance',
        label: this.locale.t('palette.openAppearance'),
        icon: 'palette' as const,
        run: () => {
          this.theme.openPanel();
          this.close();
        },
      },
      {
        id: 'theme',
        label: this.locale.t('palette.themeToggle'),
        icon: 'sun' as const,
        run: () => {
          this.theme.cycle();
          this.toast.show(this.locale.t('palette.themeToggle'), { tone: 'success' });
          this.close();
        },
      },
      {
        id: 'style-modern',
        label: this.locale.t('palette.styleModern'),
        run: () => {
          this.theme.setStyle('modern');
          this.toast.show(this.locale.t('palette.styleModern'), { tone: 'success' });
          this.close();
        },
      },
      {
        id: 'style-simple',
        label: this.locale.t('palette.styleSimple'),
        run: () => {
          this.theme.setStyle('simple');
          this.toast.show(this.locale.t('palette.styleSimple'), { tone: 'success' });
          this.close();
        },
      },
      {
        id: 'style-luxe',
        label: this.locale.t('palette.styleLuxe'),
        run: () => {
          this.theme.setStyle('luxe');
          this.toast.show(this.locale.t('palette.styleLuxe'), { tone: 'success' });
          this.close();
        },
      },
      {
        id: 'accent-reset',
        label: this.locale.t('palette.resetAccent'),
        run: () => {
          this.theme.resetAccent();
          this.toast.show(this.locale.t('palette.resetAccent'), { tone: 'success' });
          this.close();
        },
      },
      {
        id: 'locale',
        label: this.locale.t('palette.localeToggle'),
        run: () => {
          this.locale.setLocale(this.locale.locale() === 'en' ? 'th' : 'en');
          this.toast.show(this.locale.t('palette.localeToggle'), { tone: 'success' });
          this.close();
        },
      },
      {
        id: 'contrast',
        label: this.locale.t('palette.contrastToggle'),
        run: () => {
          this.contrast.toggle();
          this.toast.show(this.locale.t('palette.contrastToggle'), { tone: 'success' });
          this.close();
        },
      },
    ].filter((item) => fuzzy(q, item.label));
    const ask: PaletteItem[] = q
      ? [
          {
            id: 'ask',
            label: this.locale.t('palette.askAi', { query: q }),
            run: () => this.go('/chat', undefined, q),
          },
        ]
      : [];
    return [
      { id: 'pages', label: this.locale.t('palette.pages'), items: pages },
      { id: 'cases', label: this.locale.t('palette.caseStudies'), items: cases },
      { id: 'actions', label: this.locale.t('palette.actions'), items: actions },
      { id: 'ask', label: this.locale.t('palette.askAi', { query: q || '…' }), items: ask },
    ].filter((section) => section.items.length);
  });

  readonly flat = computed(() => this.sections().flatMap((section) => section.items));

  constructor() {
    effect(() => {
      if (!this.open()) {
        return;
      }
      if (!this.loaded) {
        this.loaded = true;
        this.projectsApi.list(100).subscribe({
          next: (response) => this.projects.set(response.items),
        });
      }
      queueMicrotask(() => this.input()?.nativeElement.focus());
    });
  }

  toggle(): void {
    if (this.open()) {
      this.close();
      return;
    }
    this.query.set('');
    this.active.set(0);
    this.open.set(true);
  }

  close(): void {
    this.open.set(false);
  }

  onQuery(value: string): void {
    this.query.set(value);
    this.active.set(0);
  }

  onDialogKey(event: KeyboardEvent): void {
    const dialog = event.currentTarget as HTMLElement;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    const items = this.flat();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.active.set(items.length ? (this.active() + 1) % items.length : 0);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.set(items.length ? (this.active() - 1 + items.length) % items.length : 0);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      items[this.active()]?.run();
      return;
    }
    trapTab(event, dialog);
  }

  isActive(id: string): boolean {
    return this.flat()[this.active()]?.id === id;
  }

  activeId(): string | null {
    return this.flat()[this.active()]?.id ?? null;
  }

  highlight(id: string): void {
    const index = this.flat().findIndex((item) => item.id === id);
    if (index >= 0) {
      this.active.set(index);
    }
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKey(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.toggle();
      return;
    }
    if (event.key === 'Escape' && this.open()) {
      this.close();
    }
  }

  private go(path: string, fragment?: string, q?: string): void {
    this.close();
    if (path === '/chat' || q) {
      this.chatSession.openDock();
      if (q) {
        this.chatSession.question.set(q);
        void this.chatSession.ask();
      }
      return;
    }
    const url = fragment ? `${path}#${fragment}` : path;
    void this.router.navigateByUrl(url);
  }
}
