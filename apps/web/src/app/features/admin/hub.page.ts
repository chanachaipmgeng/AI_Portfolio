import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth.service';
import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { AdminApi } from './admin.api';
import { AdminNavComponent } from './admin-nav.component';

@Component({
  selector: 'app-admin-hub-page',
  standalone: true,
  imports: [RouterLink, AdminNavComponent, TranslatePipe],
  templateUrl: './hub.page.html',
  styleUrl: './admin-shared.scss',
})
export class AdminHubPage implements OnInit {
  private readonly adminApi = inject(AdminApi);
  private readonly auth = inject(AuthService);
  readonly locale = inject(LocaleService);

  readonly projectCount = signal(0);
  readonly skillCount = signal(0);
  readonly mediaCount = signal(0);
  readonly pendingSync = signal(0);
  readonly feedbackCount = signal(0);
  readonly recentFeedback = signal<
    { rating: string; question: string; createdAt: string }[]
  >([]);
  readonly penalties = signal<{ id: string; downs: number }[]>([]);
  readonly applyStatus = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.adminApi.listProjects().subscribe({
      next: (res) => {
        this.projectCount.set(res.total);
        this.pendingSync.set(res.items.filter((p) => p.neo4jSyncStatus !== 'SYNCED').length);
      },
      error: () => this.error.set(this.locale.t('admin.loadProjectsFailed')),
    });
    this.adminApi.listSkills().subscribe({
      next: (res) => this.skillCount.set(res.items.length),
      error: () => this.error.set(this.locale.t('admin.loadSkillsFailed')),
    });
    this.adminApi.listMedia().subscribe({
      next: (res) => this.mediaCount.set(res.total),
      error: () => this.error.set(this.locale.t('admin.loadMediaFailed')),
    });
    this.adminApi.listChatFeedback().subscribe({
      next: (res) => {
        this.feedbackCount.set(res.total);
        this.recentFeedback.set(
          res.items.slice(0, 5).map((f) => ({
            rating: f.rating,
            question: f.question || '(no question)',
            createdAt: f.createdAt,
          })),
        );
      },
    });
    this.adminApi.listChatFeedbackPenalties().subscribe({
      next: (res) => this.penalties.set(res.items ?? []),
    });
  }

  applyFeedbackPolicy(): void {
    this.applyStatus.set('Applying…');
    this.adminApi.applyChatFeedbackPolicy().subscribe({
      next: (res) => {
        this.penalties.set(res.top ?? []);
        this.applyStatus.set(
          `Applied — ${res.penalizedSources} sources penalized from ${res.downVotes} downs.`,
        );
      },
      error: () => this.applyStatus.set('Apply failed.'),
    });
  }

  logout(): void {
    this.auth.clear();
    location.href = '/admin/login';
  }
}
