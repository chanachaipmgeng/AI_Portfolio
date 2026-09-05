import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { EvidenceItem, QuantifiedResult } from '../../data/project.models';

export interface Skill {
  id: string;
  name: string;
  slug: string;
  category?: string | null;
}

export interface AdminProject {
  id: string;
  slug: string;
  title: string;
  summary?: string | null;
  quantifiedResults: QuantifiedResult[];
  skillNames: string[];
  problemContext: string;
  roleScope: string;
  methodology: string;
  evidence: EvidenceItem[];
  lessonsLearned: string;
  publishedAt?: string | null;
  published: boolean;
  neo4jSyncStatus: 'PENDING' | 'SYNCED' | 'FAILED' | string;
  syncError?: string | null;
  updatedAt?: string | null;
}

export interface ProjectWrite {
  slug: string;
  title: string;
  summary?: string | null;
  problemContext: string;
  roleScope: string;
  quantifiedResults: QuantifiedResult[];
  methodology: string;
  evidence: EvidenceItem[];
  lessonsLearned: string;
  skillIds: string[];
  published: boolean;
}

export interface SyncLog {
  id: string;
  projectId: string;
  status: string;
  message?: string | null;
  startedAt: string;
  finishedAt?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/admin';

  login(email: string, password: string): Observable<{ accessToken: string; expiresIn: number }> {
    return this.http.post<{ accessToken: string; expiresIn: number }>(`${this.base}/auth/login`, {
      email,
      password,
    });
  }

  listProjects(): Observable<{ items: AdminProject[]; total: number }> {
    return this.http.get<{ items: AdminProject[]; total: number }>(`${this.base}/projects`);
  }

  createProject(body: ProjectWrite): Observable<AdminProject> {
    return this.http.post<AdminProject>(`${this.base}/projects`, body);
  }

  updateProject(id: string, body: ProjectWrite): Observable<AdminProject> {
    return this.http.put<AdminProject>(`${this.base}/projects/${id}`, body);
  }

  deleteProject(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/projects/${id}`);
  }

  listSkills(): Observable<{ items: Skill[] }> {
    return this.http.get<{ items: Skill[] }>(`${this.base}/skills`);
  }

  createSkill(body: { name: string; slug: string; category?: string }): Observable<Skill> {
    return this.http.post<Skill>(`${this.base}/skills`, body);
  }

  retrySync(projectId: string): Observable<AdminProject> {
    return this.http.post<AdminProject>(`${this.base}/sync/${projectId}/retry`, {});
  }

  syncLogs(projectId: string): Observable<SyncLog[]> {
    return this.http.get<SyncLog[]>(`${this.base}/projects/${projectId}/sync-logs`);
  }
}
