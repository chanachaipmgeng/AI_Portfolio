import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth.service';
import { AdminApi, AdminProject, Skill } from './admin.api';

@Component({
  selector: 'app-admin-projects-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './projects.page.html',
  styleUrl: './projects.page.scss',
})
export class AdminProjectsPage implements OnInit {
  private readonly adminApi = inject(AdminApi);
  private readonly auth = inject(AuthService);

  readonly projects = signal<AdminProject[]>([]);
  readonly skills = signal<Skill[]>([]);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly loading = signal(true);
  readonly retryingId = signal<string | null>(null);
  readonly skillName = signal('');
  readonly skillSlug = signal('');
  readonly skillCategory = signal('');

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
        this.error.set('Failed to load projects.');
        this.loading.set(false);
      },
    });
    this.adminApi.listSkills().subscribe({
      next: (res) => this.skills.set(res.items),
    });
  }

  retry(project: AdminProject): void {
    this.error.set(null);
    this.notice.set(`Re-queued sync for “${project.title}”…`);
    this.retryingId.set(project.id);
    this.adminApi.retrySync(project.id).subscribe({
      next: (updated) => {
        this.projects.update((items) => items.map((p) => (p.id === updated.id ? updated : p)));
        this.notice.set(
          `Sync status for “${updated.title}” is now ${updated.neo4jSyncStatus}. Refreshing shortly…`,
        );
        setTimeout(() => {
          this.reload();
          this.retryingId.set(null);
          this.notice.set(`Last refresh complete. Check the Sync column for “${updated.title}”.`);
        }, 1500);
      },
      error: () => {
        this.error.set('Retry failed. Confirm you are still logged in, then try again.');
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
      error: () => this.error.set('Delete failed.'),
    });
  }

  createSkill(): void {
    const name = this.skillName().trim();
    const slug = this.skillSlug().trim();
    if (!name || !slug) {
      return;
    }
    this.adminApi
      .createSkill({ name, slug, category: this.skillCategory().trim() || undefined })
      .subscribe({
        next: () => {
          this.skillName.set('');
          this.skillSlug.set('');
          this.skillCategory.set('');
          this.reload();
        },
        error: () => this.error.set('Could not create skill.'),
      });
  }

  logout(): void {
    this.auth.clear();
    location.href = '/admin/login';
  }
}
