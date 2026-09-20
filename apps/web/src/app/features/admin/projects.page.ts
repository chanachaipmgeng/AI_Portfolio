import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { ADMIN_CRUD_ICONS } from '../../shared/icons';
import { AdminApi, AdminProject } from './admin.api';

export type ProjectFilter = 'all' | 'published' | 'draft' | 'failed';

@Component({
  selector: 'app-admin-projects-page',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ...ADMIN_CRUD_ICONS],
  templateUrl: './projects.page.html',
  styleUrl: './admin-shared.scss',
})
export class AdminProjectsPage implements OnInit {
  private readonly adminApi = inject(AdminApi);
  readonly locale = inject(LocaleService);

  readonly projects = signal<AdminProject[]>([]);
  readonly filter = signal<ProjectFilter>('all');
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly loading = signal(true);
  readonly retryingId = signal<string | null>(null);

  readonly filtered = computed(() => {
    const items = this.projects();
    switch (this.filter()) {
      case 'published':
        return items.filter((p) => p.published);
      case 'draft':
        return items.filter((p) => !p.published);
      case 'failed':
        return items.filter((p) => p.neo4jSyncStatus === 'FAILED');
      default:
        return items;
    }
  });

  ngOnInit(): void {
    this.reload();
  }

  setFilter(next: ProjectFilter): void {
    this.filter.set(next);
  }

  reload(): void {
    this.loading.set(true);
    this.adminApi.listProjects().subscribe({
      next: (res) => {
        this.projects.set(res.items);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(this.locale.t('admin.loadProjectsFailed'));
        this.loading.set(false);
      },
    });
  }

  retry(project: AdminProject): void {
    this.error.set(null);
    this.notice.set(`Re-queued sync for “${project.title}”…`);
    this.retryingId.set(project.id);
    this.adminApi.retrySync(project.id).subscribe({
      next: (updated) => {
        this.projects.update((items) => items.map((p) => (p.id === updated.id ? updated : p)));
        this.notice.set(`Sync status for “${updated.title}” is now ${updated.neo4jSyncStatus}.`);
        setTimeout(() => {
          this.reload();
          this.retryingId.set(null);
        }, 1500);
      },
      error: () => {
        this.error.set(this.locale.t('admin.retryFailed'));
        this.retryingId.set(null);
        this.notice.set(null);
      },
    });
  }

  remove(project: AdminProject): void {
    if (!confirm(`Delete “${project.title}”?`)) {
      return;
    }
    this.adminApi.deleteProject(project.id).subscribe({
      next: () => this.reload(),
      error: () => this.error.set(this.locale.t('admin.deleteFailed')),
    });
  }
}
