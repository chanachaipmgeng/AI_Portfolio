import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';

import { ProjectsApi } from '../../core/projects.api';
import { SeoService } from '../../core/seo.service';
import { ProjectDetail } from '../../data/project.models';
import { SixBeatComponent } from '../../shared/six-beat.component';

@Component({
  selector: 'app-case-study-page',
  standalone: true,
  imports: [SixBeatComponent, RouterLink],
  templateUrl: './case-study.page.html',
  styleUrl: './case-study.page.scss',
})
export class CaseStudyPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly projectsApi = inject(ProjectsApi);
  private readonly seo = inject(SeoService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly project = signal<ProjectDetail | null>(null);

  ngOnInit(): void {
    this.route.paramMap
      .pipe(switchMap((params) => this.projectsApi.bySlug(params.get('slug') ?? '')))
      .subscribe({
        next: (project) => {
          this.project.set(project);
          this.seo.setCaseStudy(project);
          this.loading.set(false);
          this.error.set(null);
        },
        error: () => {
          this.project.set(null);
          this.error.set('Case study not found.');
          this.loading.set(false);
        },
      });
  }
}
