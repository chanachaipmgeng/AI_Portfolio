import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';

import { ChatSessionService } from '../../core/chat-session.service';
import { LocaleService } from '../../core/locale.service';
import { ProjectsApi } from '../../core/projects.api';
import { SeoService } from '../../core/seo.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { GalleryImage, ProjectDetail, ProjectSummary } from '../../data/project.models';
import { AI_CORE_STATUS_SLUGS } from '../../data/site-content';
import { AiCoreStatusComponent } from '../../shared/ai-core-status.component';
import { CASE_STUDY_ICONS } from '../../shared/icons';
import { CountUpDirective } from '../../shared/count-up.directive';
import { LightboxComponent } from '../../shared/lightbox.component';
import { ProjectGalleryComponent } from '../../shared/project-gallery.component';
import { RevealDirective } from '../../shared/reveal.directive';
import { SixBeatComponent } from '../../shared/six-beat.component';
import { ToastService } from '../../shared/toast.service';

@Component({
  selector: 'app-case-study-page',
  standalone: true,
  imports: [
    SixBeatComponent,
    ProjectGalleryComponent,
    RevealDirective,
    RouterLink,
    TranslatePipe,
    LightboxComponent,
    CountUpDirective,
    AiCoreStatusComponent,
    ...CASE_STUDY_ICONS,
  ],
  templateUrl: './case-study.page.html',
  styleUrl: './case-study.page.scss',
})
export class CaseStudyPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly projectsApi = inject(ProjectsApi);
  private readonly seo = inject(SeoService);
  private readonly toast = inject(ToastService);
  private readonly chatSession = inject(ChatSessionService);
  readonly locale = inject(LocaleService);

  private static catalog: ProjectSummary[] | null = null;

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly project = signal<ProjectDetail | null>(null);
  readonly activeBeat = signal('beat-problem');
  readonly prevProject = signal<ProjectSummary | null>(null);
  readonly nextProject = signal<ProjectSummary | null>(null);
  readonly heroShot = signal<GalleryImage | null>(null);

  /** Prefer `i18n.th` overlays when UI locale is Thai. */
  readonly displayProject = computed((): ProjectDetail | null => {
    const raw = this.project();
    if (!raw || this.locale.locale() !== 'th') {
      return raw;
    }
    const th = raw.i18n?.th;
    if (!th) {
      return raw;
    }
    return {
      ...raw,
      title: th.title ?? raw.title,
      summary: th.summary ?? raw.summary,
      businessImpact: th.businessImpact ?? raw.businessImpact,
      problemContext: th.problemContext ?? raw.problemContext,
      roleScope: th.roleScope ?? raw.roleScope,
      methodology: th.methodology ?? raw.methodology,
      lessonsLearned: th.lessonsLearned ?? raw.lessonsLearned,
    };
  });

  /** Shared-platform case studies show live ai-core health under the hero. */
  readonly showAiCoreStatus = computed(() =>
    AI_CORE_STATUS_SLUGS.includes(this.project()?.slug ?? ''),
  );

  readonly thOverlayActive = computed(() => {
    const raw = this.project();
    return this.locale.locale() === 'th' && !!raw?.i18n?.th?.title;
  });

  /** Hero shot: a real product image only. Architecture SVGs stay in Evidence. */
  readonly productGallery = computed((): GalleryImage[] => {
    const project = this.displayProject();
    if (!project) {
      return [];
    }
    const slides = (project.gallery ?? []).filter(
      (item) => !!item.url && !this.isArchitectureAsset(item.url),
    );
    if (slides.length) {
      return slides;
    }
    const cover = project.coverImageUrl;
    if (cover && !this.isArchitectureAsset(cover)) {
      return [{ url: cover, altText: project.title, caption: null }];
    }
    return [];
  });

  /** First public http(s) evidence link, shown as Open site. */
  readonly liveUrl = computed(() => {
    const hit = this.displayProject()?.evidence.find(
      (item) => item.kind === 'link' && /^https?:\/\//i.test(item.url ?? ''),
    );
    return hit?.url ?? null;
  });

  /** Results beat lists only metrics beyond the three hero cards. */
  readonly extraResults = computed(
    () => this.displayProject()?.quantifiedResults.slice(3) ?? [],
  );

  readonly beats = computed(() => {
    const extra = this.extraResults();
    return CaseStudyPage.beatNav.filter((beat) => beat.id !== 'beat-results' || extra.length > 0);
  });

  private static readonly beatNav = [
    { id: 'beat-problem', key: 'sixBeat.problem' },
    { id: 'beat-role', key: 'sixBeat.role' },
    { id: 'beat-results', key: 'sixBeat.results' },
    { id: 'beat-method', key: 'sixBeat.method' },
    { id: 'beat-evidence', key: 'sixBeat.evidence' },
    { id: 'beat-lessons', key: 'sixBeat.lessons' },
  ] as const;

  askAbout(event: Event, title: string): void {
    event.preventDefault();
    const q = this.locale.t('caseStudy.askAboutQ', { title });
    this.chatSession.openDock();
    this.chatSession.question.set(q);
    void this.chatSession.ask();
  }

  ngOnInit(): void {
    if (CaseStudyPage.catalog) {
      this.syncNeighbors();
    } else {
      this.projectsApi.list(100).subscribe({
        next: (response) => {
          CaseStudyPage.catalog = response.items;
          this.syncNeighbors();
        },
      });
    }

    this.route.paramMap
      .pipe(switchMap((params) => this.projectsApi.bySlug(params.get('slug') ?? '')))
      .subscribe({
        next: (project) => {
          this.project.set(project);
          this.seo.setCaseStudy(project);
          // Lets the Ask dock offer a "tell me about this project" chip.
          this.chatSession.setPageContext({ kind: 'project', slug: project.slug, title: project.title });
          this.loading.set(false);
          this.error.set(null);
          this.activeBeat.set('beat-problem');
          this.syncNeighbors();
        },
        error: () => {
          this.project.set(null);
          this.error.set(this.locale.t('caseStudy.notFound'));
          this.loading.set(false);
        },
      });
  }

  ngOnDestroy(): void {
    this.chatSession.setPageContext(null);
  }

  onBeat(id: string): void {
    this.activeBeat.set(id);
  }

  openHero(image: GalleryImage): void {
    this.heroShot.set(image);
  }

  async copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(globalThis.location.href);
      this.toast.show(this.locale.t('caseStudy.linkCopied'), { tone: 'success' });
    } catch {
      this.toast.show(this.locale.t('caseStudy.copyLink'));
    }
  }

  private isArchitectureAsset(url: string): boolean {
    return /\/architecture-[^/?#]+\.svg(?:[?#]|$)/i.test(url);
  }

  private syncNeighbors(): void {
    const items = CaseStudyPage.catalog;
    const slug = this.project()?.slug;
    if (!items || !slug) {
      return;
    }
    const index = items.findIndex((item) => item.slug === slug);
    this.prevProject.set(index > 0 ? items[index - 1] : null);
    this.nextProject.set(index >= 0 && index < items.length - 1 ? items[index + 1] : null);
  }
}
