import { Injectable, inject, signal } from '@angular/core';

import {
  HERO_DIAGRAM,
  HOME_COMPETENCIES,
  HomeCompetency,
  LEADERSHIP_ICONS,
  LEADERSHIP_KEYS,
  MATRIX_BUCKETS,
  PALETTE_PAGES,
  PROJECT_DIAGRAMS,
  RADAR_CATEGORY_ORDER,
  RADAR_MAX_AXES,
  SITE_BRAND,
  SITE_CONTACT,
} from '../data/site-content';
import { ProfileApi } from './profile.api';

export interface SiteContact {
  name: string;
  jobTitle: string;
  email: string;
  linkedIn: string;
  github: string;
  githubRepo: string;
  resumeUrl: string;
  company: string;
  location: string;
  aboutLead: string;
}

/**
 * Single place for public-site structural content (brand, contact, home catalogs).
 * UI chrome strings stay in i18n; CMS body stays on the API.
 */
@Injectable({ providedIn: 'root' })
export class SiteContentService {
  private readonly profileApi = inject(ProfileApi);
  private contactLoaded = false;

  readonly brand = SITE_BRAND;
  readonly competencies: readonly HomeCompetency[] = HOME_COMPETENCIES;
  readonly heroDiagramPath = HERO_DIAGRAM;
  readonly projectDiagrams = PROJECT_DIAGRAMS;
  readonly matrixBuckets = MATRIX_BUCKETS;
  readonly radarCategoryOrder = RADAR_CATEGORY_ORDER;
  readonly radarMaxAxes = RADAR_MAX_AXES;
  readonly leadershipKeys = LEADERSHIP_KEYS;
  readonly leadershipIcons = LEADERSHIP_ICONS;
  readonly palettePages = PALETTE_PAGES;

  /** Live contact for shell footer — starts as SITE_CONTACT, refreshed from profile. */
  readonly contact = signal<SiteContact>({ ...SITE_CONTACT });

  /** Defaults for SEO / JSON-LD when a page has no profile payload yet. */
  defaults(): SiteContact {
    return { ...SITE_CONTACT };
  }

  ensureContact(): void {
    if (this.contactLoaded) {
      return;
    }
    this.contactLoaded = true;
    this.profileApi.get().subscribe((profile) => {
      this.contact.set({
        name: profile.name || SITE_CONTACT.name,
        jobTitle: profile.jobTitle || profile.headline || SITE_CONTACT.jobTitle,
        email: profile.email || SITE_CONTACT.email,
        linkedIn: profile.linkedIn || SITE_CONTACT.linkedIn,
        github: profile.github || SITE_CONTACT.github,
        githubRepo: SITE_CONTACT.githubRepo,
        resumeUrl: profile.resumeUrl || SITE_CONTACT.resumeUrl,
        company: profile.company || SITE_CONTACT.company,
        location: profile.location || SITE_CONTACT.location,
        aboutLead: profile.about?.[0] || SITE_CONTACT.aboutLead,
      });
    });
  }

  diagramForSlug(slug: string): string {
    return this.projectDiagrams[slug] || this.heroDiagramPath;
  }
}
