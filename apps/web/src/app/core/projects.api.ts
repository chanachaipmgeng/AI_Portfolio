import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { ProjectDetail, ProjectFacets, ProjectListResponse } from '../data/project.models';

export interface ProjectQuery {
  limit?: number;
  offset?: number;
  featured?: boolean;
  category?: string | null;
  skills?: string[];
  skillCategory?: string | null;
  q?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ProjectsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1';

  list(limit = 20, offset = 0, featured?: boolean): Observable<ProjectListResponse> {
    return this.search({ limit, offset, featured });
  }

  search(query: ProjectQuery): Observable<ProjectListResponse> {
    let params = new HttpParams()
      .set('limit', String(query.limit ?? 20))
      .set('offset', String(query.offset ?? 0));
    if (query.featured === true) {
      params = params.set('featured', 'true');
    }
    if (query.category) {
      params = params.set('category', query.category);
    }
    if (query.skillCategory) {
      params = params.set('skillCategory', query.skillCategory);
    }
    if (query.q?.trim()) {
      params = params.set('q', query.q.trim());
    }
    for (const slug of query.skills ?? []) {
      params = params.append('skill', slug);
    }
    return this.http.get<ProjectListResponse>(`${this.baseUrl}/projects`, { params });
  }

  facets(): Observable<ProjectFacets> {
    return this.http.get<ProjectFacets>(`${this.baseUrl}/projects/facets`);
  }

  bySlug(slug: string): Observable<ProjectDetail> {
    return this.http.get<ProjectDetail>(`${this.baseUrl}/projects/${slug}`);
  }
}
