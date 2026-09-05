import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ProjectsApi } from '../../core/projects.api';
import { SeoService } from '../../core/seo.service';
import { ProjectSummary } from '../../data/project.models';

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
