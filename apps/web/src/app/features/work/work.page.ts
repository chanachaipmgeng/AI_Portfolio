import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, debounceTime, switchMap } from 'rxjs';

import { LocaleService } from '../../core/locale.service';
import { ProjectsApi } from '../../core/projects.api';
import { SeoService } from '../../core/seo.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { ProjectFacets, ProjectSummary, SkillFacet } from '../../data/project.models';
import { WORK_ICONS } from '../../shared/icons';
import { mediaUrl } from '../../shared/media-url';
import { ProjectGalleryComponent } from '../../shared/project-gallery.component';
import { RevealDirective } from '../../shared/reveal.directive';
import { SpotlightDirective } from '../../shared/spotlight.directive';

interface SkillGroup {
  category: string;
  skills: SkillFacet[];
  visible: SkillFacet[];
  hiddenCount: number;
}

const SKILLS_PREVIEW = 4;

@Component({
  selector: 'app-work-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslatePipe,
    ProjectGalleryComponent,
    RevealDirective,
    SpotlightDirective,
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
          this.projects.set(response.items);
          this.total.set(response.total);
          this.loading.set(false);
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

  coverFor(project: ProjectSummary): string {
    return mediaUrl(project.coverImageUrl || '/assets/architecture-overview.svg');
  }

  private refresh(): void {
    this.loading.set(true);
    this.error.set(null);
    this.reload$.next();
  }
}
