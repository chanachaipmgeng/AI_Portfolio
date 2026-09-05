import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ProjectsApi } from '../../core/projects.api';
import { SeoService } from '../../core/seo.service';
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
  private readonly seo = inject(SeoService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly projects = signal<ProjectSummary[]>([]);

  readonly competencies: Competency[] = [
    {
      title: 'Front-end architecture',
      blurb:
        'Led enterprise Angular upgrades (v14–22) with Signals, zoneless-ready patterns, Standalone Components, Syncfusion, and Bold Reports.',
      tags: ['Angular 14–22', 'Signals', 'Zoneless', 'TypeScript', 'Tailwind', 'Syncfusion'],
      link: '/work/enterprise-hr-dashboard',
      linkLabel: 'HR platform case study',
    },
    {
      title: 'Backend & data integration',
      blurb:
        'Enterprise backends across FastAPI, Spring Boot/JBoss, Node.js, PostgreSQL, and Oracle — with clear source-of-truth boundaries.',
      tags: ['FastAPI', 'Spring Boot', 'Node.js', 'PostgreSQL', 'Oracle'],
      link: '/work/graph-rag-portfolio-platform',
      linkLabel: 'GraphRAG architecture',
    },
    {
      title: 'AI & vision R&D',
      blurb:
        'Applied Data Science background to detection pipelines, GraphRAG assistants, Gemini/Genkit integrations, and vector retrieval.',
      tags: ['YOLOv8', 'InsightFace', 'DeepSORT', 'Gemini', 'GraphRAG', 'pgvector'],
      link: '/work/ai-vision-detection-pipelines',
      linkLabel: 'Vision pipeline case study',
    },
    {
      title: 'DevOps & security',
      blurb:
        'Dockerized delivery, GitLab CI/CD in enterprise teams, Azure AD SSO, RBAC, and Playwright/Vitest quality gates.',
      tags: ['Docker', 'GitLab CI', 'Azure AD', 'RBAC', 'Playwright', 'Vitest'],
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
        'On-device YOLOv8 ONNX with WebGPU→WASM and a worker toggle — the public demo companion to confidential vision R&D.',
      tags: ['YOLOv8', 'WebGPU', 'WASM'],
      link: '/vision',
      linkLabel: 'Open playground',
      visualHint: 'On-device inference loop',
    },
  ];

  readonly leadershipPoints = [
    'Team training: Angular structure/upgrades (incl. modern Angular patterns), Docker workflows, and GitLab CI/CD pipelines for developers.',
    'Technology evaluation: edge computing / camera hardware assessments (including overseas trips such as Shenzhen/Wuhan vendor evaluations) and tool selection for enterprise adoption.',
    'Impact framing: lead migration and architecture design for enterprise web apps with Angular Signals — better rendering performance and developer experience, not just “built screens.”',
    'IT & Data Science foundation applied to vector retrieval, GraphRAG topology, and AI integration pipelines you can ask about live in chat.',
  ];

  /** High-level diagrams for confidential / enterprise narratives (no proprietary source). */
  readonly projectDiagrams: Record<string, string> = {
    'enterprise-hr-dashboard': '/assets/architecture-hr.svg',
    'ai-vision-detection-pipelines': '/assets/architecture-vision.svg',
    'graph-rag-portfolio-platform': '/assets/architecture-overview.svg',
    'testing-cicd-automation': '/assets/architecture-cicd.svg',
  };

  diagramFor(slug: string): string {
    return this.projectDiagrams[slug] ?? '/assets/architecture-overview.svg';
  }

  ngOnInit(): void {
    this.projectsApi.list().subscribe({
      next: (response) => {
        this.projects.set(response.items);
        this.seo.setHome(response.items);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Unable to load projects from the API.');
        this.loading.set(false);
      },
    });
  }
}
