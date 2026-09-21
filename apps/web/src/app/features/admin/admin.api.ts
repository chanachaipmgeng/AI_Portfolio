import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { EvidenceItem, GalleryImage, ProjectI18n, QuantifiedResult } from '../../data/project.models';
import { Profile } from '../../data/profile';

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
  coverImageUrl?: string | null;
  previewVideoUrl?: string | null;
  featured?: boolean;
  featuredRank?: number | null;
  problemContext: string;
  roleScope: string;
  methodology: string;
  evidence: EvidenceItem[];
  lessonsLearned: string;
  businessImpact?: string | null;
  publishedAt?: string | null;
  published: boolean;
  neo4jSyncStatus: 'PENDING' | 'SYNCED' | 'FAILED' | string;
  syncError?: string | null;
  updatedAt?: string | null;
  category?: string | null;
  client?: string | null;
  period?: string | null;
  gallery?: GalleryImage[];
  i18n?: ProjectI18n | null;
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
  businessImpact?: string | null;
  skillIds: string[];
  published: boolean;
  coverImageUrl?: string | null;
  previewVideoUrl?: string | null;
  featured?: boolean;
  featuredRank?: number | null;
  category?: string | null;
  client?: string | null;
  period?: string | null;
  gallery?: GalleryImage[];
  i18n?: ProjectI18n | null;
}

export interface SyncLog {
  id: string;
  projectId: string;
  status: string;
  message?: string | null;
  startedAt: string;
  finishedAt?: string | null;
}

export interface MediaAsset {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  altText?: string | null;
  createdAt: string;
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

  faceLogin(
    email: string,
    descriptor: number[],
  ): Observable<{ accessToken: string; expiresIn: number }> {
    return this.http.post<{ accessToken: string; expiresIn: number }>(
      `${this.base}/auth/face-login`,
      { email, descriptor },
    );
  }

  faceStatus(): Observable<{ enrolled: boolean; enrolledAt?: string | null }> {
    return this.http.get<{ enrolled: boolean; enrolledAt?: string | null }>(`${this.base}/auth/face`);
  }

  faceEnroll(descriptor: number[]): Observable<{ enrolled: boolean; enrolledAt?: string | null }> {
    return this.http.post<{ enrolled: boolean; enrolledAt?: string | null }>(
      `${this.base}/auth/face/enroll`,
      { descriptor },
    );
  }

  faceClear(): Observable<{ enrolled: boolean; enrolledAt?: string | null }> {
    return this.http.delete<{ enrolled: boolean; enrolledAt?: string | null }>(`${this.base}/auth/face`);
  }

  listProjects(): Observable<{ items: AdminProject[]; total: number }> {
    return this.http.get<{ items: AdminProject[]; total: number }>(`${this.base}/projects`);
  }

  getProject(id: string): Observable<AdminProject> {
    return this.http.get<AdminProject>(`${this.base}/projects/${id}`);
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

  updateSkill(id: string, body: { name: string; slug: string; category?: string }): Observable<Skill> {
    return this.http.put<Skill>(`${this.base}/skills/${id}`, body);
  }

  deleteSkill(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/skills/${id}`);
  }

  listMedia(): Observable<{ items: MediaAsset[]; total: number }> {
    return this.http.get<{ items: MediaAsset[]; total: number }>(`${this.base}/media`);
  }

  uploadMedia(file: File, altText?: string): Observable<MediaAsset> {
    const form = new FormData();
    form.append('file', file);
    if (altText) {
      form.append('altText', altText);
    }
    return this.http.post<MediaAsset>(`${this.base}/media`, form);
  }

  updateMedia(id: string, body: { altText?: string | null }): Observable<MediaAsset> {
    return this.http.patch<MediaAsset>(`${this.base}/media/${id}`, body);
  }

  deleteMedia(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/media/${id}`);
  }

  getProfile(): Observable<Profile> {
    return this.http.get<Profile>(`${this.base}/profile`);
  }

  saveProfile(body: Profile): Observable<Profile> {
    return this.http.put<Profile>(`${this.base}/profile`, body);
  }

  retrySync(projectId: string): Observable<AdminProject> {
    return this.http.post<AdminProject>(`${this.base}/sync/${projectId}/retry`, {});
  }

  syncLogs(projectId: string): Observable<SyncLog[]> {
    return this.http.get<SyncLog[]>(`${this.base}/projects/${projectId}/sync-logs`);
  }

  listChatFeedback(): Observable<{
    items: {
      id: string;
      messageId: string;
      rating: string;
      question: string;
      answerSnippet: string;
      createdAt: string;
    }[];
    total: number;
  }> {
    return this.http.get<{
      items: {
        id: string;
        messageId: string;
        rating: string;
        question: string;
        answerSnippet: string;
        createdAt: string;
      }[];
      total: number;
    }>(`${this.base}/chat-feedback`);
  }

  applyChatFeedbackPolicy(): Observable<{
    ok: boolean;
    downVotes: number;
    penalizedSources: number;
    top: { id: string; downs: number }[];
  }> {
    return this.http.post<{
      ok: boolean;
      downVotes: number;
      penalizedSources: number;
      top: { id: string; downs: number }[];
    }>(`${this.base}/chat-feedback/apply`, {});
  }

  listChatFeedbackPenalties(): Observable<{ items: { id: string; downs: number }[] }> {
    return this.http.get<{ items: { id: string; downs: number }[] }>(
      `${this.base}/chat-feedback/penalties`,
    );
  }
}
