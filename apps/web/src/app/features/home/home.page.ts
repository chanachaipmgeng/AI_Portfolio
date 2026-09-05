import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { ProfileApi } from '../../core/profile.api';
import { ProjectsApi } from '../../core/projects.api';
import { SeoService } from '../../core/seo.service';
import { PROFILE_FALLBACK, Profile } from '../../data/profile';
import { ProjectSummary } from '../../data/project.models';

export interface Competency {
  title: string;
  blurb: string;
  tags: string[];
  link: string;
  linkLabel: string;
}

export interface LiveDemo {
  title: string;
  blurb: string;
  tags: string[];
  link: string;
  linkLabel: string;
  visualHint: string;
}

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage implements OnInit {
  private readonly projectsApi = inject(ProjectsApi);
  private readonly profileApi = inject(ProfileApi);
  private readonly seo = inject(SeoService);

  readonly profile = signal<Profile>(PROFILE_FALLBACK);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly projects = signal<ProjectSummary[]>([]);

  readonly competencies: Competency[] = [
    {
      title: 'Front-end architecture',
      blurb:
        'Led enterprise Angular upgrades (v14–22) with Signals, zoneless-ready patterns, Standalone Components, Syncfusion, and Bold Reports at myHR.',
      tags: ['Angular 14–22', 'Signals', 'Zoneless', 'TypeScript', 'Tailwind', 'Syncfusion'],
      link: '/work/enterprise-hr-dashboard',
      linkLabel: 'HR platform case study',
    },
    {
      title: 'Backend & data integration',
      blurb:
        'Full-stack delivery across FastAPI, Spring Boot, Node.js, PostgreSQL/pgvector, and Oracle — clear source-of-truth boundaries.',
      tags: ['FastAPI', 'Spring Boot', 'Node.js', 'PostgreSQL', 'Oracle', 'pgvector'],
      link: '/work/graph-rag-portfolio-platform',
      linkLabel: 'GraphRAG architecture',
    },
    {
      title: 'AI & vision R&D',
      blurb:
        'DPU Data Science foundations applied to IVAP-style pipelines — InsightFace, YOLOv8, face-api.js, multi-tenant RBAC, and GPU workers.',
      tags: ['YOLOv8', 'InsightFace', 'face-api.js', 'Gemini', 'GraphRAG', 'pgvector'],
      link: '/work/ai-vision-detection-pipelines',
      linkLabel: 'Vision pipeline case study',
    },
    {
      title: 'DevOps & security',
      blurb:
        'Jenkins CI/CD (incl. automated pipeline cloning), Docker, Azure AD SSO, RBAC, and Playwright/Vitest quality gates.',
      tags: ['Jenkins', 'Docker', 'Azure AD', 'RBAC', 'Playwright', 'Vitest'],
      link: '/work/testing-cicd-automation',
      linkLabel: 'CI/CD & testing case study',
    },
  ];

  readonly liveDemos: LiveDemo[] = [
    {
      title: 'Knowledge graph workspace',
      blurb:
        'Interview-ready Neo4j workspace: server layout, Leiden communities, and sigma.js rendering — no browser→Bolt.',
      tags: ['Neo4j', 'Leiden', 'sigma.js'],
      link: '/graph',
      linkLabel: 'Explore graph',
      visualHint: 'Interactive skill ↔ project network',
    },
    {
      title: 'Edge vision playground',
      blurb:
        'On-device YOLOv8 ONNX with WebGPU→WASM and a worker toggle — public demo companion to confidential IVAP R&D.',
      tags: ['YOLOv8', 'WebGPU', 'WASM'],
      link: '/vision',
      linkLabel: 'Open playground',
      visualHint: 'On-device inference loop',
    },
  ];

  readonly leadershipPoints = [
    'Mentorship at myHR: design technical assessments, standardize Git workflows, and run CI/CD training for the development team.',
    'Technology evaluation: edge computing / camera hardware assessments (including overseas trips such as Shenzhen/Wuhan) and tool selection for enterprise adoption.',
    'Impact framing: lead migration and architecture design for enterprise Angular apps with Signals — better rendering performance and developer experience.',
    'DPU Information Technology and Data Science (GPA 3.97) applied to vector retrieval, GraphRAG topology, and AI integration pipelines you can ask about live in chat.',
  ];

  readonly projectDiagrams: Record<string, string> = {
    'enterprise-hr-dashboard': '/assets/architecture-hr.svg',
    'ai-vision-detection-pipelines': '/assets/architecture-vision.svg',
    'graph-rag-portfolio-platform': '/assets/architecture-overview.svg',
    'testing-cicd-automation': '/assets/architecture-cicd.svg',
  };

  diagramFor(project: ProjectSummary): string {
    return (
      project.coverImageUrl ||
      this.projectDiagrams[project.slug] ||
      '/assets/architecture-overview.svg'
    );
  }

  ngOnInit(): void {
    forkJoin({
      projects: this.projectsApi.list(5, 0, true),
      profile: this.profileApi.get(),
    }).subscribe({
      next: ({ projects, profile }) => {
        this.projects.set(projects.items);
        this.profile.set(profile);
        this.seo.setHome(projects.items, profile);
        this.loading.set(false);
        queueMicrotask(() => this.bindPreviewVideos());
      },
      error: () => {
        this.error.set('Unable to load projects from the API.');
        this.loading.set(false);
      },
    });
  }

  private bindPreviewVideos(): void {
    const reduceMotion =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      return;
    }
    document.querySelectorAll<HTMLElement>('.feature').forEach((feature) => {
      const video = feature.querySelector('video.feature__video');
      if (!(video instanceof HTMLVideoElement)) {
        return;
      }
      const play = () => {
        void video.play().catch(() => undefined);
      };
      const pause = () => {
        video.pause();
        video.currentTime = 0;
      };
      feature.addEventListener('mouseenter', play);
      feature.addEventListener('mouseleave', pause);
      feature.addEventListener('focusin', play);
      feature.addEventListener('focusout', pause);
    });
  }
}
