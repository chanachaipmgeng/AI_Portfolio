import { NgOptimizedImage } from '@angular/common';
import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, debounceTime, switchMap } from 'rxjs';

import { LocaleService } from '../../core/locale.service';
import { ProjectsApi } from '../../core/projects.api';
import { SeoService } from '../../core/seo.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { ProjectFacets, ProjectSummary, SkillFacet } from '../../data/project.models';
import { CardTiltDirective } from '../../shared/card-tilt.directive';
import { WORK_ICONS } from '../../shared/icons';
import { mediaUrl } from '../../shared/media-url';
import { EditorialSectionComponent } from '../../shared/editorial-section.component';
import { RevealDirective } from '../../shared/reveal.directive';
import { SpotlightDirective } from '../../shared/spotlight.directive';
import { withViewTransition } from '../../shared/view-transition';

interface SkillGroup {
  category: string;
  skills: SkillFacet[];
  visible: SkillFacet[];
  hiddenCount: number;
}

const SKILLS_PREVIEW = 4;
const LAYOUT_KEY = 'ai-portfolio-work-layout';

function readLayout(): 'grid' | 'list' {
  try {
    return localStorage.getItem(LAYOUT_KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

function impactScore(project: ProjectSummary): number {
  const metrics = project.quantifiedResults?.length ?? 0;
  const featured = project.featured ? 2 : 0;
  const rank = project.featuredRank != null ? Math.max(0, 20 - project.featuredRank) : 0;
  return metrics * 3 + featured + rank;
}

@Component({
  selector: 'app-work-page',
  standalone: true,
  imports: [
    NgOptimizedImage,
    RouterLink,
    TranslatePipe,
    RevealDirective,
    EditorialSectionComponent,
    SpotlightDirective,
    CardTiltDirective,
    ...WORK_ICONS,
  ],
  templateUrl: './work.page.html',
  styleUrl: './work.page.scss',
})
export class WorkPage implements OnInit {
  private readonly projectsApi = inject(ProjectsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly seo = inject(SeoService);
  readonly locale = inject(LocaleService);

  private readonly reload$ = new Subject<void>();

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly projects = signal<ProjectSummary[]>([]);
  readonly total = signal(0);
  readonly facets = signal<ProjectFacets>({
    categories: [],
    skills: [],
    skillCategories: [],
    total: 0,
  });

  readonly query = signal('');
  readonly category = signal<string | null>(null);
  readonly skillCategory = signal<string | null>(null);
  readonly selectedSkills = signal<string[]>([]);
  readonly filtersOpen = signal(false);
  readonly skillsExpanded = signal(false);
  readonly sort = signal<'recent' | 'impact'>('recent');
  readonly layout = signal<'grid' | 'list'>(readLayout());

  readonly visibleProjects = computed(() => {
    const items = this.projects();
    if (this.sort() !== 'impact') {
      return items;
    }
    return [...items].sort((a, b) => impactScore(b) - impactScore(a) || a.title.localeCompare(b.title));
  });

  readonly hasFilters = computed(
    () =>
      !!this.query().trim() ||
      !!this.category() ||
      !!this.skillCategory() ||
      this.selectedSkills().length > 0,
  );

  readonly skillGroups = computed<SkillGroup[]>(() => {
    const active = this.skillCategory();
    const expanded = this.skillsExpanded();
    const selected = new Set(this.selectedSkills());
    const groups = new Map<string, SkillFacet[]>();
    for (const skill of this.facets().skills) {
      const category = skill.category || 'Other';
      if (active && category !== active) {
        continue;
      }
      const bucket = groups.get(category);
      if (bucket) {
        bucket.push(skill);
      } else {
        groups.set(category, [skill]);
      }
    }
    return [...groups.entries()].map(([category, skills]) => {
      const prioritized = [
        ...skills.filter((s) => selected.has(s.slug)),
        ...skills.filter((s) => !selected.has(s.slug)),
      ];
      const visible = expanded ? prioritized : prioritized.slice(0, SKILLS_PREVIEW);
      return {
        category,
        skills: prioritized,
        visible,
        hiddenCount: Math.max(0, prioritized.length - visible.length),
      };
    });
  });

  readonly hasHiddenSkills = computed(() =>
    this.skillGroups().some((g) => g.hiddenCount > 0),
  );

  constructor() {
    effect(() => {
      this.locale.locale();
      this.seo.setWorkIndex(this.facets().total);
    });

    this.reload$
      .pipe(
        debounceTime(180),
        switchMap(() =>
          this.projectsApi.search({
            limit: 100,
            category: this.category(),
            skillCategory: this.skillCategory(),
            skills: this.selectedSkills(),
            q: this.query(),
          }),
        ),
      )
      .subscribe({
        next: (response) => {
          withViewTransition(() => {
            this.projects.set(response.items);
            this.total.set(response.total);
            this.loading.set(false);
          });
        },
        error: () => {
          this.error.set(this.locale.t('work.loadError'));
          this.loading.set(false);
        },
      });
  }

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const skills = params.getAll('skill').filter(Boolean);
    if (skills.length) {
      this.selectedSkills.set(skills);
      this.skillsExpanded.set(true);
      this.filtersOpen.set(true);
    }
    const category = params.get('category');
    if (category) {
      this.category.set(category);
      this.filtersOpen.set(true);
    }

    this.projectsApi.facets().subscribe({
      next: (facets) => this.facets.set(facets),
      error: () => undefined,
    });
    this.refresh();
  }

  toggleFiltersPanel(): void {
    this.filtersOpen.update((open) => !open);
  }

  toggleSkillsExpanded(): void {
    this.skillsExpanded.update((open) => !open);
  }

  onSearch(value: string): void {
    this.query.set(value);
    this.refresh();
  }

  toggleCategory(value: string): void {
    this.category.update((current) => (current === value ? null : value));
    this.refresh();
  }

  toggleSkillCategory(value: string): void {
    this.skillCategory.update((current) => (current === value ? null : value));
    const active = this.skillCategory();
    if (active) {
      const allowed = new Set(
        this.facets()
          .skills.filter((skill) => (skill.category || 'Other') === active)
          .map((skill) => skill.slug),
      );
      this.selectedSkills.update((slugs) => slugs.filter((slug) => allowed.has(slug)));
    }
    this.refresh();
  }

  toggleSkill(slug: string): void {
    this.selectedSkills.update((slugs) =>
      slugs.includes(slug) ? slugs.filter((item) => item !== slug) : [...slugs, slug],
    );
    this.refresh();
  }

  clearFilters(): void {
    this.query.set('');
    this.category.set(null);
    this.skillCategory.set(null);
    this.selectedSkills.set([]);
    this.refresh();
  }

  setSort(next: 'recent' | 'impact'): void {
    if (next === this.sort()) {
      return;
    }
    withViewTransition(() => this.sort.set(next));
  }

  setLayout(next: 'grid' | 'list'): void {
    if (next === this.layout()) {
      return;
    }
    this.layout.set(next);
    try {
      localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      /* ignore */
    }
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

  coverTone(category: string | null | undefined): string {
    const key = (category || '').toLowerCase();
    if (key.includes('ai') || key.includes('vision') || key.includes('knowledge') || key.includes('graph')) {
      return 'ai';
    }
    if (key.includes('book') || key.includes('pay') || key.includes('commerce')) {
      return 'pay';
    }
    return 'enterprise';
  }

  private refresh(): void {
    this.loading.set(true);
    this.error.set(null);
    this.reload$.next();
  }

  retryLoad(): void {
    this.refresh();
  }
}
