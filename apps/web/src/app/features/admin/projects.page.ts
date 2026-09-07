import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth.service';
import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { AdminApi, AdminProject } from './admin.api';
import { AdminNavComponent } from './admin-nav.component';

@Component({
  selector: 'app-admin-projects-page',
  standalone: true,
  imports: [RouterLink, AdminNavComponent, TranslatePipe],
  templateUrl: './projects.page.html',
  styleUrl: './admin-shared.scss',
})
export class AdminProjectsPage implements OnInit {
  private readonly adminApi = inject(AdminApi);
  private readonly auth = inject(AuthService);
  readonly locale = inject(LocaleService);

  readonly projects = signal<AdminProject[]>([]);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly loading = signal(true);
  readonly retryingId = signal<string | null>(null);

  ngOnInit(): void {
    this.reload();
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

  logout(): void {
    this.auth.clear();
    location.href = '/admin/login';
  }
}
