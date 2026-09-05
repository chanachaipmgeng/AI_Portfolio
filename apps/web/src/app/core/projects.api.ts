import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { ProjectDetail, ProjectListResponse } from '../data/project.models';

@Injectable({ providedIn: 'root' })
export class ProjectsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1';

  list(limit = 20, offset = 0, featured?: boolean): Observable<ProjectListResponse> {
    const params: Record<string, string | number | boolean> = { limit, offset };
    if (featured === true) {
      params['featured'] = true;
    }
    return this.http.get<ProjectListResponse>(`${this.baseUrl}/projects`, { params });
  }

  bySlug(slug: string): Observable<ProjectDetail> {
    return this.http.get<ProjectDetail>(`${this.baseUrl}/projects/${slug}`);
  }
}
