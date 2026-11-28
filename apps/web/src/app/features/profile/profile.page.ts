import { NgOptimizedImage } from '@angular/common';
import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { LocaleService } from '../../core/locale.service';
import { ProfileApi } from '../../core/profile.api';
import { ProjectsApi } from '../../core/projects.api';
import { SeoService } from '../../core/seo.service';
import { SiteContentService } from '../../core/site-content.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { PROFILE_FALLBACK, Profile, ProfileExperience, localizeProfile } from '../../data/profile';
import { ProjectSummary, SkillFacet } from '../../data/project.models';
import { CountUpDirective } from '../../shared/count-up.directive';
import { EditorialSectionComponent } from '../../shared/editorial-section.component';
import { PROFILE_ICONS } from '../../shared/icons';
import { MagneticDirective } from '../../shared/magnetic.directive';
import { RevealDirective } from '../../shared/reveal.directive';
import { ScrollSpyDirective } from '../../shared/scroll-spy.directive';
import { SkillRadarAxis, SkillRadarComponent } from '../../shared/skill-radar.component';

interface SkillGroup {
  category: string;
  skills: SkillFacet[];
}

interface EmployerGroup {
  org: string;
  location: string | null;
  logoUrl?: string;
  roles: ProfileExperience[];
  related: { slug: string; title: string }[];
}

@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [
    NgOptimizedImage,
    RouterLink,
    TranslatePipe,
    RevealDirective,
    EditorialSectionComponent,
    CountUpDirective,
    MagneticDirective,
    SkillRadarComponent,
    ScrollSpyDirective,
    ...PROFILE_ICONS,
  ],
  templateUrl: './profile.page.html',
  styleUrl: './profile.page.scss',
})
export class ProfilePage implements OnInit {
  private readonly site = inject(SiteContentService);
  readonly leadershipKeys = this.site.leadershipKeys;
  readonly leadershipIcons = this.site.leadershipIcons;

  private readonly profileApi = inject(ProfileApi);
  private readonly projectsApi = inject(ProjectsApi);
  private readonly seo = inject(SeoService);
  readonly locale = inject(LocaleService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly profile = signal<Profile>(PROFILE_FALLBACK);
  readonly skills = signal<SkillFacet[]>([]);
  readonly projectCount = signal(0);
  readonly catalog = signal<ProjectSummary[]>([]);

  readonly displayProfile = computed(() =>
    localizeProfile(this.profile(), this.locale.locale()),
  );

  readonly expandedJobs = signal<Set<string>>(new Set());
  readonly certsExpanded = signal(false);

  toggleJob(jobId: string): void {
    const next = new Set(this.expandedJobs());
    if (next.has(jobId)) {
      next.delete(jobId);
    } else {
      next.add(jobId);
    }
    this.expandedJobs.set(next);
  }

  toggleCerts(): void {
    this.certsExpanded.update((open) => !open);
  }

  readonly visibleCerts = computed(() => {
    const all = this.displayProfile().certifications;
    return this.certsExpanded() ? all : all.slice(0, 5);
  });

  readonly hasMoreCerts = computed(() => this.displayProfile().certifications.length > 5);

  readonly avatarUrl = computed(() => this.displayProfile().avatarUrl ?? '');
  readonly resumeUrl = computed(() => this.displayProfile().resumeUrl || '/resume.html');
  readonly yearsExperience = computed(() => this.displayProfile().yearsExperience ?? 0);

  readonly languageLine = computed(() =>
    (this.displayProfile().languages ?? [])
      .map((lang) => (lang.level ? `${lang.name} (${lang.level})` : lang.name))
      .join(' · '),
  );

  /** Experience collapsed by employer. Logos stay on the English record when a locale overlay omits them. */
  readonly experienceGroups = computed((): EmployerGroup[] => {
    const jobs = this.displayProfile().experience;
    const logos = this.profile().experience;
    const groups: EmployerGroup[] = [];
    for (const job of jobs) {
      const last = groups.at(-1);
      const logoUrl =
        job.logoUrl ||
        logos.find((item) => sameEmployer(item.org, job.org) && item.logoUrl)?.logoUrl;
      if (last && sameEmployer(last.org, job.org)) {
        last.roles.push(job);
        if (!last.logoUrl && logoUrl) {
          last.logoUrl = logoUrl;
        }
        if (last.location && last.location !== job.location) {
          last.location = null;
        }
        continue;
      }
      groups.push({
        org: job.org,
        location: job.location,
        logoUrl,
        roles: [job],
        related: this.relatedStudies(job.org),
      });
    }
    return groups;
  });

  readonly currentRoleId = computed(() => {
    const jobs = this.displayProfile().experience;
    const current = jobs.find((job) => /present|ปัจจุบัน/i.test(job.period)) ?? jobs[0];
    return current ? current.title + current.period : '';
  });

  /** Two-letter monogram used until a headshot is uploaded in Admin. */
  readonly monogram = computed(() =>
    this.displayProfile()
      .name.split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join(''),
  );

  readonly skillGroups = computed<SkillGroup[]>(() => {
    const bySource = new Map<string, SkillFacet[]>();
    for (const skill of this.skills()) {
      const category = skill.category || 'Other';
      const bucket = bySource.get(category);
      if (bucket) {
        bucket.push(skill);
      } else {
        bySource.set(category, [skill]);
      }
    }

    const groups: SkillGroup[] = [];
    const consumed = new Set<string>();
    for (const bucket of this.site.matrixBuckets) {
      const merged: SkillFacet[] = [];
      for (const source of bucket.sources) {
        const skills = bySource.get(source);
        if (skills?.length) {
          merged.push(...skills);
          consumed.add(source);
        }
      }
      if (merged.length) {
        merged.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
        groups.push({ category: bucket.key, skills: merged });
      }
    }
    // Leftover categories keep their own column.
    for (const [category, skills] of bySource) {
      if (consumed.has(category) || !skills.length) {
        continue;
      }
      skills.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
      groups.push({ category, skills });
    }
    return groups;
  });

  readonly activeSection = signal('skills-heading');

  readonly sections = computed(() => {
    this.locale.locale();
    const items = [
      { id: 'skills-heading', key: 'profile.skillsHeading', show: this.skillGroups().length > 0 },
      { id: 'experience-heading', key: 'profile.experienceHeading', show: true },
      { id: 'about-heading', key: 'profile.aboutHeading', show: true },
      { id: 'education-heading', key: 'profile.educationHeading', show: true },
      {
        id: 'certs-heading',
        key: 'profile.certificationsHeading',
        show: this.displayProfile().certifications.length > 0,
      },
    ];
    return items.filter((item) => item.show).map((item) => ({ id: item.id, label: this.locale.t(item.key) }));
  });

  private relatedStudies(org: string): { slug: string; title: string }[] {
    const thai = this.locale.locale() === 'th';
    return this.catalog()
      .filter((project) => sameEmployer(org, project.client))
      .slice(0, 6)
      .map((project) => ({
        slug: project.slug,
        title: (thai && project.i18n?.th?.title) || project.title,
      }));
  }

  orgMark(org: string): string {
    const parts = org.split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || org.slice(0, 2).toUpperCase();
  }

  /** Relative project coverage per skill category for the SVG radar. */
  readonly radarAxes = computed<SkillRadarAxis[]>(() => {
    const scored = this.skillGroups().map((group) => ({
      label: group.category,
      raw: group.skills.reduce((sum, skill) => sum + Math.max(1, skill.count), 0),
    }));
    if (scored.length < 3) {
      return [];
    }
    const ranked = [...scored].sort((a, b) => b.raw - a.raw).slice(0, this.site.radarMaxAxes);
    ranked.sort((a, b) => {
      const ao = this.site.radarCategoryOrder.findIndex((name) => name === a.label);
      const bo = this.site.radarCategoryOrder.findIndex((name) => name === b.label);
      return (ao === -1 ? 99 : ao) - (bo === -1 ? 99 : bo) || a.label.localeCompare(b.label);
    });
    const max = Math.max(...ranked.map((item) => item.raw), 1);
    return ranked.map((item) => ({
      label: item.label,
      value: Math.sqrt(item.raw / max),
    }));
  });

  constructor() {
    effect(() => {
      this.locale.locale();
      if (!this.loading()) {
        this.seo.setProfilePage(this.displayProfile());
      }
    });
  }

  ngOnInit(): void {
    forkJoin({
      profile: this.profileApi.get(),
      facets: this.projectsApi.facets(),
      projects: this.projectsApi.list(100),
    }).subscribe({
      next: ({ profile, facets, projects }) => {
        this.profile.set(profile);
        this.skills.set(facets.skills);
        this.catalog.set(projects.items);
        this.projectCount.set(facets.total);
        this.loading.set(false);
        this.seo.setProfilePage(localizeProfile(profile, this.locale.locale()));
      },
      error: () => {
        this.error.set(this.locale.t('profile.loadError'));
        this.loading.set(false);
      },
    });
  }
}

function sameEmployer(org: string, client: string | null | undefined): boolean {
  const left = normalizeOrg(org);
  const right = normalizeOrg(client ?? '');
  if (left.length < 3 || right.length < 3) {
    return false;
  }
  return left === right || left.includes(right) || right.includes(left);
}

function normalizeOrg(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
