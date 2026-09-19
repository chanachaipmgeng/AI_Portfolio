import { NgOptimizedImage } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { LocaleService } from '../../core/locale.service';
import { ProfileApi } from '../../core/profile.api';
import { ProjectsApi } from '../../core/projects.api';
import { SeoService } from '../../core/seo.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { PROFILE_FALLBACK, Profile, localizeProfile } from '../../data/profile';
import { ProjectSummary } from '../../data/project.models';
import { ConstellationComponent } from '../../shared/constellation.component';
import { CountUpDirective } from '../../shared/count-up.directive';
import { HOME_ICONS } from '../../shared/icons';
import { MagneticDirective } from '../../shared/magnetic.directive';
import { RevealDirective } from '../../shared/reveal.directive';
import { SpotlightDirective } from '../../shared/spotlight.directive';
import { mediaUrl } from '../../shared/media-url';
import { preferReducedMotion } from '../../shared/motion';

export interface Competency {
  titleKey: string;
  blurbKey: string;
  tags: string[];
  link: string;
  linkLabelKey: string;
  /** Lucide attribute name used in template (e.g. lucideLayoutDashboard). */
  icon: 'layoutDashboard' | 'gitBranch' | 'scanEye' | 'network';
}

export interface LiveDemo {
  titleKey: string;
  blurbKey: string;
  tags: string[];
  link: string;
  linkLabelKey: string;
  visualHintKey: string;
}

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [
    NgOptimizedImage,
    RouterLink,
    TranslatePipe,
    ConstellationComponent,
    RevealDirective,
    CountUpDirective,
    SpotlightDirective,
    MagneticDirective,
    ...HOME_ICONS,
  ],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage implements OnInit, OnDestroy {
  private readonly projectsApi = inject(ProjectsApi);
  private readonly profileApi = inject(ProfileApi);
  private readonly seo = inject(SeoService);
  private readonly router = inject(Router);
  readonly locale = inject(LocaleService);

  readonly profile = signal<Profile>(PROFILE_FALLBACK);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly projects = signal<ProjectSummary[]>([]);
  readonly projectTotal = signal(0);
  readonly heroQuestion = signal('');
  readonly promptIndex = signal(0);
  private promptTimer: ReturnType<typeof setInterval> | null = null;

  /** Locale-aware public chrome fields (headline/about/location). */
  readonly displayProfile = computed(() =>
    localizeProfile(this.profile(), this.locale.locale()),
  );

  readonly topEducation = computed(() => this.displayProfile().education[0]?.school ?? '');

  readonly headlineParts = computed(() =>
    this.displayProfile()
      .headline.split(/\s*\|\s*/)
      .map((part) => part.trim())
      .filter(Boolean),
  );

  readonly heroPlaceholder = computed(() => {
    this.locale.locale();
    const prompts = this.locale.list('chat.suggestedPrompts');
    return prompts[this.promptIndex() % Math.max(prompts.length, 1)] || this.locale.t('home.askPlaceholder');
  });

  readonly hubPrompt = computed(() => {
    this.locale.locale();
    const prompts = this.locale.list('chat.suggestedPrompts');
    if (!prompts.length) {
      return this.locale.t('home.hubChat');
    }
    return prompts[(this.promptIndex() + 1) % prompts.length];
  });

  readonly monogram = computed(() => {
    const parts = this.displayProfile().name.split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'AI';
  });

  readonly competencies: Competency[] = [
    {
      titleKey: 'home.compFeTitle',
      blurbKey: 'home.compFeBlurb',
      tags: ['Angular 14–22', 'Signals', 'Zoneless', 'TypeScript', 'Tailwind', 'Syncfusion'],
      link: '/work/enterprise-hr-dashboard',
      linkLabelKey: 'home.compFeLink',
      icon: 'layoutDashboard',
    },
    {
      titleKey: 'home.compBeTitle',
      blurbKey: 'home.compBeBlurb',
      tags: ['FastAPI', 'Neo4j', 'PostgreSQL', 'Redis', 'GraphRAG', 'Gemini'],
      link: '/work/graph-rag-portfolio-platform',
      linkLabelKey: 'home.compBeLink',
      icon: 'gitBranch',
    },
    {
      titleKey: 'home.compAiTitle',
      blurbKey: 'home.compAiBlurb',
      tags: ['YOLOv8', 'InsightFace', 'face-api.js', 'Gemini', 'GraphRAG', 'pgvector'],
      link: '/work/ai-vision-detection-pipelines',
      linkLabelKey: 'home.compAiLink',
      icon: 'scanEye',
    },
    {
      titleKey: 'home.compOpsTitle',
      blurbKey: 'home.compOpsBlurb',
      tags: ['Jenkins', 'Docker', 'Azure AD', 'RBAC', 'Playwright', 'Vitest'],
      link: '/work/testing-cicd-automation',
      linkLabelKey: 'home.compOpsLink',
      icon: 'network',
    },
  ];

  readonly liveDemos: LiveDemo[] = [
    {
      titleKey: 'home.demoGraphTitle',
      blurbKey: 'home.demoGraphBlurb',
      tags: ['Neo4j', 'Leiden', 'ECharts'],
      link: '/graph',
      linkLabelKey: 'home.demoGraphLink',
      visualHintKey: 'home.demoGraphHint',
    },
    {
      titleKey: 'home.demoVisionTitle',
      blurbKey: 'home.demoVisionBlurb',
      tags: ['YOLOv8', 'WebGPU', 'WASM'],
      link: '/vision',
      linkLabelKey: 'home.demoVisionLink',
      visualHintKey: 'home.demoVisionHint',
    },
  ];

  readonly leadershipKeys = ['home.lead1', 'home.lead2', 'home.lead3', 'home.lead4'] as const;
  readonly leadershipIcons = ['award', 'user', 'layers', 'zap'] as const;

  readonly heroDiagram = mediaUrl('/assets/architecture-overview.svg');

  readonly projectDiagrams: Record<string, string> = {
    'enterprise-hr-dashboard': '/assets/architecture-hr.svg',
    'ai-vision-detection-pipelines': '/assets/architecture-vision.svg',
    'graph-rag-portfolio-platform': '/assets/architecture-overview.svg',
    'testing-cicd-automation': '/assets/architecture-cicd.svg',
    'dgf-enterprise-ynex': '/assets/architecture-dgf.svg',
    'planetarium-eticket-booking': '/assets/architecture-eticket.svg',
  };

  constructor() {
    effect(() => {
      this.locale.locale();
      if (this.loading()) {
        return;
      }
      this.seo.setHome(this.projects(), this.displayProfile());
    });
  }

  diagramFor(project: ProjectSummary): string {
    const raw =
      project.coverImageUrl ||
      this.projectDiagrams[project.slug] ||
      '/assets/architecture-overview.svg';
    return mediaUrl(raw);
  }

  onDiagramError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img) {
      img.style.visibility = 'hidden';
      img.parentElement?.classList.add('is-media-fallback');
    }
  }

  askFromHero(event: Event): void {
    event.preventDefault();
    const q = this.heroQuestion().trim() || this.heroPlaceholder();
    void this.router.navigate(['/chat'], { queryParams: { q } });
  }

  ngOnInit(): void {
    if (!preferReducedMotion()) {
      this.promptTimer = setInterval(() => {
        const count = this.locale.list('chat.suggestedPrompts').length || 1;
        this.promptIndex.update((index) => (index + 1) % count);
      }, 4000);
    }
    forkJoin({
      projects: this.projectsApi.list(5, 0, true),
      catalog: this.projectsApi.list(1),
      profile: this.profileApi.get(),
    }).subscribe({
      next: ({ projects, catalog, profile }) => {
        this.projects.set(projects.items);
        this.projectTotal.set(catalog.total);
        this.profile.set(profile);
        this.seo.setHome(projects.items, localizeProfile(profile, this.locale.locale()));
        this.loading.set(false);
        queueMicrotask(() => this.bindPreviewVideos());
      },
      error: () => {
        this.error.set(this.locale.t('home.loadError'));
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    if (this.promptTimer) {
      clearInterval(this.promptTimer);
    }
  }

  private bindPreviewVideos(): void {
    const reduceMotion =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      return;
    }
    document.querySelectorAll<HTMLElement>('.feature').forEach((feature) => {
      const video = feature.querySelector('video.feature__video');
      if (!(video instanceof HTMLVideoElement)) {
        return;
      }
      const play = () => {
        void video.play().catch(() => undefined);
      };
      const pause = () => {
        video.pause();
        video.currentTime = 0;
      };
      feature.addEventListener('mouseenter', play);
      feature.addEventListener('mouseleave', pause);
      feature.addEventListener('focusin', play);
      feature.addEventListener('focusout', pause);
    });
  }
}
