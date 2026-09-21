import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { DOCUMENT } from '@angular/common';

import { ProjectDetail, ProjectSummary } from '../data/project.models';
import { SITE_BRAND, SITE_CONTACT } from '../data/site-content';
import { LocaleService } from './locale.service';

const JSON_LD_ID = 'ai-portfolio-jsonld';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly locale = inject(LocaleService);

  setHome(projects: ProjectSummary[], profile?: {
    name: string;
    jobTitle?: string;
    headline?: string;
    email?: string;
    location?: string;
    company?: string;
    linkedIn?: string;
    github?: string;
    about?: string[];
  }): void {
    const name = profile?.name ?? SITE_CONTACT.name;
    const jobTitle = profile?.jobTitle || profile?.headline || SITE_CONTACT.jobTitle;
    const email = profile?.email ?? SITE_CONTACT.email;
    const location = profile?.location ?? SITE_CONTACT.location;
    const company = profile?.company ?? SITE_CONTACT.company;
    const linkedIn = profile?.linkedIn ?? SITE_CONTACT.linkedIn;
    const github = profile?.github ?? SITE_CONTACT.github;
    const description = profile?.about?.[0] ?? SITE_CONTACT.aboutLead;

    this.title.setTitle(this.locale.t('seo.homeTitle', { name }));
    this.meta.updateTag({
      name: 'description',
      content: this.locale.t('seo.homeDescription', { jobTitle, company, location }),
    });

    const person = {
      '@type': 'Person',
      name,
      jobTitle,
      email,
      url: this.document.location.origin,
      address: {
        '@type': 'PostalAddress',
        addressLocality: location.split(',')[0]?.trim() || 'Nonthaburi',
        addressCountry: 'TH',
      },
      worksFor: {
        '@type': 'Organization',
        name: company,
      },
      alumniOf: [
        {
          '@type': 'CollegeOrUniversity',
          name: 'Dhurakij Pundit University',
        },
      ],
      sameAs: [linkedIn, github].filter(Boolean),
      knowsAbout: [...new Set(projects.flatMap((p) => p.skillNames))],
      description,
    };

    const profilePage = {
      '@type': 'ProfilePage',
      name: SITE_BRAND,
      url: this.document.location.origin,
      mainEntity: person,
    };

    const software = projects.map((project) => ({
      '@type': 'SoftwareSourceCode',
      name: project.title,
      description: project.summary ?? undefined,
      codeRepository: `${this.document.location.origin}/work/${project.slug}`,
      programmingLanguage: project.skillNames,
    }));

    this.setJsonLd({
      '@context': 'https://schema.org',
      '@graph': [person, profilePage, ...software],
    });
  }

  setWorkIndex(total: number): void {
    this.title.setTitle(this.locale.t('seo.workTitle'));
    this.meta.updateTag({
      name: 'description',
      content: this.locale.t('seo.workDescription', { total }),
    });
  }

  setProfilePage(profile: { name: string; jobTitle?: string; headline?: string; location?: string }): void {
    const name = profile.name;
    const jobTitle = profile.jobTitle || profile.headline || '';
    this.title.setTitle(this.locale.t('seo.profileTitle', { name }));
    this.meta.updateTag({
      name: 'description',
      content: this.locale.t('seo.profileDescription', {
        name,
        jobTitle,
        location: profile.location ?? '',
      }),
    });
  }

  setCaseStudy(project: ProjectDetail): void {
    this.title.setTitle(this.locale.t('seo.caseTitle', { title: project.title }));
    this.meta.updateTag({
      name: 'description',
      content: project.summary ?? project.problemContext.slice(0, 160),
    });

    this.setJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Person',
          name: SITE_CONTACT.name,
          jobTitle: SITE_CONTACT.jobTitle,
          email: SITE_CONTACT.email,
          sameAs: [SITE_CONTACT.linkedIn, SITE_CONTACT.github],
        },
        {
          '@type': 'ProfilePage',
          name: SITE_BRAND,
          url: this.document.location.origin,
        },
        {
          '@type': 'SoftwareSourceCode',
          name: project.title,
          description: project.summary ?? undefined,
          codeRepository: `${this.document.location.origin}/work/${project.slug}`,
          programmingLanguage: project.skillNames,
          about: project.problemContext,
        },
      ],
    });
  }

  private setJsonLd(payload: unknown): void {
    let script = this.document.getElementById(JSON_LD_ID) as HTMLScriptElement | null;
    if (!script) {
      script = this.document.createElement('script');
      script.type = 'application/ld+json';
      script.id = JSON_LD_ID;
      this.document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(payload);
  }
}
