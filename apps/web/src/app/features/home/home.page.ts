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
      blurb: 'Zoneless Angular, Signals, and structured Six-Beat case studies built for humans and AI parsers.',
      tags: ['Angular', 'TypeScript', 'Signals', 'Zoneless', 'Tailwind'],
      link: '/work/graph-rag-portfolio-platform',
      linkLabel: 'Read case study',
    },
    {
      title: 'Backend & data',
      blurb: 'FastAPI orchestration with PostgreSQL as source of truth and Neo4j as the derived knowledge graph.',
      tags: ['Python', 'FastAPI', 'PostgreSQL', 'Neo4j', 'Redis'],
      link: '/graph',
      linkLabel: 'Open graph workspace',
    },
    {
      title: 'Applied AI & vision',
      blurb: 'Hybrid GraphRAG chat plus on-device YOLOv8 — WebGPU with WASM fallback and adaptive frame drop.',
      tags: ['GraphRAG', 'Gemini', 'YOLOv8', 'ONNX', 'WebGPU'],
      link: '/vision',
      linkLabel: 'Try vision playground',
    },
    {
      title: 'Infra & quality',
      blurb: 'Compose edge with Nginx hardening, GitHub Actions verify suite, and Playwright flows.',
      tags: ['Docker', 'Nginx', 'GitHub Actions', 'Playwright'],
      link: '/chat',
      linkLabel: 'Ask the GraphRAG chat',
    },
  ];

  readonly liveDemos: LiveDemo[] = [
    {
      title: 'Knowledge graph workspace',
      blurb:
        'Server-precomputed centrality, Leiden communities, and force-directed layout rendered with sigma.js — no browser→Neo4j.',
      tags: ['sigma.js', 'Leiden', 'layoutX/Y'],
      link: '/graph',
      linkLabel: 'Explore graph',
      visualHint: 'Interactive skill ↔ project network',
    },
    {
      title: 'Edge vision playground',
      blurb:
        'YOLOv8 ONNX in a dedicated worker. Toggle worker vs main thread to feel the jank trade-off interviewers ask about.',
      tags: ['Web Worker', 'WebGPU', 'WASM'],
      link: '/vision',
      linkLabel: 'Open playground',
      visualHint: 'On-device inference loop',
    },
  ];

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
