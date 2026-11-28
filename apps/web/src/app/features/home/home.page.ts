import { NgOptimizedImage } from '@angular/common';
import { AuraOrbComponent } from '../chat/aura-orb.component';
import { Component, OnInit, AfterViewInit, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChatSessionService } from '../../core/chat-session.service';
import { catchError, forkJoin, of } from 'rxjs';

import { LocaleService } from '../../core/locale.service';
import { ProfileApi } from '../../core/profile.api';
import { ProjectsApi } from '../../core/projects.api';
import { SeoService } from '../../core/seo.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { PROFILE_FALLBACK, Profile, localizeProfile } from '../../data/profile';
import { ProjectFacets, ProjectSummary } from '../../data/project.models';
import { SiteContentService } from '../../core/site-content.service';
import { CardTiltDirective } from '../../shared/card-tilt.directive';
import { ConstellationComponent } from '../../shared/constellation.component';
import { CountUpDirective } from '../../shared/count-up.directive';
import { EditorialSectionComponent } from '../../shared/editorial-section.component';
import { HOME_ICONS } from '../../shared/icons';
import { HorizonGlowComponent } from '../../shared/horizon-glow.component';
import { MagneticDirective } from '../../shared/magnetic.directive';
import { RevealDirective } from '../../shared/reveal.directive';
import { SpotlightDirective } from '../../shared/spotlight.directive';
import { mediaUrl } from '../../shared/media-url';
@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [
    NgOptimizedImage,
    RouterLink,
    TranslatePipe,
    ConstellationComponent,
    HorizonGlowComponent,
    RevealDirective,
    EditorialSectionComponent,
    CountUpDirective,
    SpotlightDirective,
    MagneticDirective,
    CardTiltDirective,
    ...HOME_ICONS,
    AuraOrbComponent,
  ],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage implements OnInit, AfterViewInit {
  private readonly projectsApi = inject(ProjectsApi);
  private readonly profileApi = inject(ProfileApi);
  private readonly seo = inject(SeoService);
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
  readonly skillCount = signal(0);
  readonly showIntro = signal(false);
  readonly isShrinking = signal(false);
  readonly introLevel = signal(0);
  readonly introText = signal('');
  private introUtterance: SpeechSynthesisUtterance | null = null;
  private introFrame = 0;

  readonly displayProfile = computed(() =>
    localizeProfile(this.profile(), this.locale.locale()),
  );

  readonly proofYears = computed(() => this.displayProfile().yearsExperience ?? 0);

  readonly headlineParts = computed(() =>
    this.displayProfile()
      .headline.split(/\s*\|\s*/)
      .map((part) => part.trim())
      .filter(Boolean),
  );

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

  /** Product still when one exists. Architecture SVGs stay on the case study. */
  productCover(project: ProjectSummary): string | null {
    const urls = [project.coverImageUrl, ...(project.gallery ?? []).map((item) => item.url)];
    const hit = urls.find((url): url is string => !!url && !this.isArchitectureAsset(url));
    return hit ? mediaUrl(hit) : null;
  }

  private isArchitectureAsset(url: string): boolean {
    return /\/architecture-[^/?#]+\.svg(?:[?#]|$)/i.test(url);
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
    const emptyFacets: ProjectFacets = { categories: [], skills: [], skillCategories: [], total: 0 };
    forkJoin({
      projects: this.projectsApi.list(3, 0, true),
      catalog: this.projectsApi.list(1),
      profile: this.profileApi.get(),
      facets: this.projectsApi.facets().pipe(catchError(() => of(emptyFacets))),
    }).subscribe({
      next: ({ projects, catalog, profile, facets }) => {
        this.projects.set(projects.items.slice(0, 3));
        this.projectTotal.set(catalog.total);
        this.skillCount.set(facets.skills.length);
        this.profile.set(profile);
        this.seo.setHome(projects.items.slice(0, 3), localizeProfile(profile, this.locale.locale()));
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

  onPreviewError(event: Event): void {
    const video = event.target;
    if (video instanceof HTMLVideoElement) {
      video.parentElement?.querySelector('.feature__preview-badge')?.remove();
      video.remove();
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
