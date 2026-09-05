import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { DOCUMENT } from '@angular/common';

import { ProjectDetail, ProjectSummary } from '../data/project.models';

const JSON_LD_ID = 'ai-portfolio-jsonld';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  setHome(projects: ProjectSummary[]): void {
    this.title.setTitle('AI Portfolio — Lead / Architect case studies');
    this.meta.updateTag({
      name: 'description',
      content:
        'Interactive enterprise portfolio demonstrating GraphRAG, edge computer vision, and polyglot persistence.',
    });

    const person = {
      '@type': 'Person',
      name: 'AI Portfolio Architect',
      jobTitle: 'Lead / System Architect',
      url: this.document.location.origin,
      knowsAbout: [...new Set(projects.flatMap((p) => p.skillNames))],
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

  setCaseStudy(project: ProjectDetail): void {
    this.title.setTitle(`${project.title} — AI Portfolio`);
    this.meta.updateTag({
      name: 'description',
      content: project.summary ?? project.problemContext.slice(0, 160),
    });

    this.setJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Person',
          name: 'AI Portfolio Architect',
          jobTitle: 'Lead / System Architect',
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
