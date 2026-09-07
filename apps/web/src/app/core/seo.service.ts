import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { DOCUMENT } from '@angular/common';

import { ProjectDetail, ProjectSummary } from '../data/project.models';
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
    const name = profile?.name ?? 'Chanachai Otepim';
    const jobTitle = profile?.jobTitle || profile?.headline || 'R&D Lead Developer | Front-End R&D Lead';
    const email = profile?.email ?? 'chanachai.pmg.eng@gmail.com';
    const location = profile?.location ?? 'Nonthaburi, Thailand';
    const company = profile?.company ?? 'myHR Corporation Limited';
    const linkedIn = profile?.linkedIn ?? 'https://www.linkedin.com/in/chanachai-otepim-715890373';
    const github = profile?.github ?? 'https://github.com/chanachaipmgeng';
    const description =
      profile?.about?.[0] ??
      '8+ years enterprise software; Front-End R&D Lead at myHR with Information Technology and Data Science (DPU) applied to AI/vector pipelines.';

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
      name: 'AI Portfolio',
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
          name: 'Chanachai Otepim',
          jobTitle: 'Front-End R&D Lead & Full-Stack Engineer',
          email: 'chanachai.pmg.eng@gmail.com',
          sameAs: [
            'https://www.linkedin.com/in/chanachai-otepim-715890373',
            'https://github.com/chanachaipmgeng',
          ],
        },
        {
          '@type': 'ProfilePage',
          name: 'AI Portfolio',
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
