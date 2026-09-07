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

interface SkillGroup {
  category: string;
  skills: SkillFacet[];
}

@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslatePipe,
    RevealDirective,
    CountUpDirective,
    MagneticDirective,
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
