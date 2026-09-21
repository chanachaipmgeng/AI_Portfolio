import { NgOptimizedImage } from '@angular/common';
import { AuraOrbComponent } from '../chat/aura-orb.component';
import { Component, OnDestroy, OnInit, AfterViewInit, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ChatSessionService } from '../../core/chat-session.service';
import { forkJoin } from 'rxjs';

import { LocaleService } from '../../core/locale.service';
import { ProfileApi } from '../../core/profile.api';
import { ProjectsApi } from '../../core/projects.api';
import { SeoService } from '../../core/seo.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { PROFILE_FALLBACK, Profile, localizeProfile } from '../../data/profile';
import { ProjectSummary } from '../../data/project.models';
import { SiteContentService } from '../../core/site-content.service';
import { ConstellationComponent } from '../../shared/constellation.component';
import { CountUpDirective } from '../../shared/count-up.directive';
import { HOME_ICONS } from '../../shared/icons';
import { MagneticDirective } from '../../shared/magnetic.directive';
import { RevealDirective } from '../../shared/reveal.directive';
import { SpotlightDirective } from '../../shared/spotlight.directive';
import { mediaUrl } from '../../shared/media-url';
import { preferReducedMotion } from '../../shared/motion';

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
    AuraOrbComponent,
  ],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage implements OnInit, AfterViewInit, OnDestroy {
  private readonly projectsApi = inject(ProjectsApi);
  private readonly profileApi = inject(ProfileApi);
  private readonly seo = inject(SeoService);
  private readonly router = inject(Router);
  private readonly chatSession = inject(ChatSessionService);
  private readonly site = inject(SiteContentService);
  readonly locale = inject(LocaleService);

  readonly brand = this.site.brand;
  readonly competencies = this.site.competencies;
  readonly heroDiagram = mediaUrl(this.site.heroDiagramPath);


  readonly profile = signal<Profile>(PROFILE_FALLBACK);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly projects = signal<ProjectSummary[]>([]);
  readonly projectTotal = signal(0);
  readonly showIntro = signal(false);
  readonly isShrinking = signal(false);
  readonly introLevel = signal(0);
  readonly introText = signal('');
  private introUtterance: SpeechSynthesisUtterance | null = null;
  private introFrame = 0;

  readonly promptIndex = signal(0);
  private promptTimer: ReturnType<typeof setInterval> | null = null;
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
    const raw = project.coverImageUrl || this.site.diagramForSlug(project.slug);
    return mediaUrl(raw);
  }

  onDiagramError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img) {
      img.style.visibility = 'hidden';
      img.parentElement?.classList.add('is-media-fallback');
    }
  }

  openDock(event: Event): void {
    event.preventDefault();
    this.chatSession.openDock();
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

  ngAfterViewInit(): void {
    // Opt-in only (?intro=1) — avoid auto-play character intro on first visit.
    if (typeof window === 'undefined') {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get('intro') !== '1') {
      return;
    }
    if (localStorage.getItem('ai-portfolio-intro-seen')) {
      return;
    }
    this.showIntro.set(true);
    setTimeout(() => this.startIntro(), 800);
  }

  private startIntro(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.skipIntro();
      return;
    }
    const msg = this.locale.t('home.introSpeech');
    this.introText.set(msg);
    this.introUtterance = new SpeechSynthesisUtterance(msg);
    this.introUtterance.lang = this.locale.speechLang();
    this.introUtterance.rate = 1.05;
    
    const animate = () => {
      this.introLevel.set(Math.random() * 0.8 + 0.2);
      this.introFrame = requestAnimationFrame(animate);
    };
    
    this.introUtterance.onstart = () => animate();
    this.introUtterance.onend = () => this.skipIntro();
    this.introUtterance.onerror = () => this.skipIntro();
    
    window.speechSynthesis.speak(this.introUtterance);
    window.setTimeout(() => {
      if (this.showIntro()) {
        this.skipIntro();
      }
    }, 2500);
  }

  skipIntro(): void {
    this.isShrinking.set(true);
    setTimeout(() => {
      this.showIntro.set(false);
      this.isShrinking.set(false);
    }, 800); // Wait for animation
    
    if (typeof window !== 'undefined') {
      localStorage.setItem('ai-portfolio-intro-seen', '1');
      if (this.introUtterance) window.speechSynthesis.cancel();
      cancelAnimationFrame(this.introFrame);
    }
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
