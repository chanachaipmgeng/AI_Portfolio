import { NgOptimizedImage } from '@angular/common';
import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { LocaleService } from '../../core/locale.service';
import { ProfileApi } from '../../core/profile.api';
import { ProjectsApi } from '../../core/projects.api';
import { SeoService } from '../../core/seo.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { PROFILE_FALLBACK, Profile, localizeProfile } from '../../data/profile';
import { SkillFacet } from '../../data/project.models';
import { CountUpDirective } from '../../shared/count-up.directive';
import { PROFILE_ICONS } from '../../shared/icons';
import { MagneticDirective } from '../../shared/magnetic.directive';
import { RevealDirective } from '../../shared/reveal.directive';
import { ScrollSpyDirective } from '../../shared/scroll-spy.directive';
import { SkillRadarAxis, SkillRadarComponent } from '../../shared/skill-radar.component';

interface SkillGroup {
  category: string;
  skills: SkillFacet[];
}

/** Preferred axis order so the radar stays stable across refreshes. */
const RADAR_CATEGORY_ORDER = [
  'Frontend',
  'Backend',
  'Data',
  'AI',
  'DevOps',
  'QA',
  'Security',
  'Integrations',
] as const;

const RADAR_MAX_AXES = 6;

@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [
    NgOptimizedImage,
    RouterLink,
    TranslatePipe,
    RevealDirective,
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
  private readonly profileApi = inject(ProfileApi);
  private readonly projectsApi = inject(ProjectsApi);
  private readonly seo = inject(SeoService);
  readonly locale = inject(LocaleService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly profile = signal<Profile>(PROFILE_FALLBACK);
  readonly skills = signal<SkillFacet[]>([]);
  readonly projectCount = signal(0);

  readonly displayProfile = computed(() =>
    localizeProfile(this.profile(), this.locale.locale()),
  );

  readonly avatarUrl = computed(() => this.displayProfile().avatarUrl ?? '');
  readonly resumeUrl = computed(() => this.displayProfile().resumeUrl || '/resume.html');
  readonly yearsExperience = computed(() => this.displayProfile().yearsExperience ?? 0);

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
    const groups = new Map<string, SkillFacet[]>();
    for (const skill of this.skills()) {
      const category = skill.category || 'Other';
      const bucket = groups.get(category);
      if (bucket) {
        bucket.push(skill);
      } else {
        groups.set(category, [skill]);
      }
    }
    return [...groups.entries()].map(([category, skills]) => ({ category, skills }));
  });

  readonly activeSection = signal('about-heading');

  readonly sections = computed(() => {
    this.locale.locale();
    const items = [
      { id: 'about-heading', key: 'profile.aboutHeading', show: true },
      { id: 'skills-heading', key: 'profile.skillsHeading', show: this.skillGroups().length > 0 },
      { id: 'experience-heading', key: 'profile.experienceHeading', show: true },
      { id: 'education-heading', key: 'profile.educationHeading', show: true },
      {
        id: 'certs-heading',
        key: 'profile.certificationsHeading',
        show: this.displayProfile().certifications.length > 0,
      },
    ];
    return items.filter((item) => item.show).map((item) => ({ id: item.id, label: this.locale.t(item.key) }));
  });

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
    const ranked = [...scored].sort((a, b) => b.raw - a.raw).slice(0, RADAR_MAX_AXES);
    ranked.sort((a, b) => {
      const ao = RADAR_CATEGORY_ORDER.findIndex((name) => name === a.label);
      const bo = RADAR_CATEGORY_ORDER.findIndex((name) => name === b.label);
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
    }).subscribe({
      next: ({ profile, facets }) => {
        this.profile.set(profile);
        this.skills.set(facets.skills);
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
