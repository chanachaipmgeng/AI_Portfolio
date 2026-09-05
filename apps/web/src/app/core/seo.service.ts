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
    this.title.setTitle('Chanachai Otepim — Front-End R&D Lead portfolio');
    this.meta.updateTag({
      name: 'description',
      content:
        '8+ years enterprise Front-End R&D Lead — Angular architecture, AI/vision pipelines, GraphRAG assistants, and CI/CD standards.',
    });

    const person = {
      '@type': 'Person',
      name: 'Chanachai Otepim',
      jobTitle: 'Front-End R&D Lead & Full-Stack Engineer',
      email: 'chanachai.pmg.eng@gmail.com',
      url: this.document.location.origin,
      sameAs: [
        'https://www.linkedin.com/in/chanachai-otepim-715890373',
        'https://github.com/chanachaipmgeng',
      ],
      knowsAbout: [...new Set(projects.flatMap((p) => p.skillNames))],
      description:
        '8+ years enterprise software; Front-End R&D Lead with Information Technology and Data Science background applied to AI/vector pipelines.',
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
