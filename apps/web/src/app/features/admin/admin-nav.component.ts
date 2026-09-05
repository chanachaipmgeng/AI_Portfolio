import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-admin-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="admin-nav" aria-label="CMS">
      <a routerLink="/admin" routerLinkActive="is-active" [routerLinkActiveOptions]="{ exact: true }"
        >Hub</a
      >
      <a routerLink="/admin/projects" routerLinkActive="is-active">Projects</a>
      <a routerLink="/admin/skills" routerLinkActive="is-active">Skills</a>
      <a routerLink="/admin/media" routerLinkActive="is-active">Media</a>
      <a routerLink="/admin/profile" routerLinkActive="is-active">Profile</a>
    </nav>
  `,
  styles: `
    .admin-nav {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1.25rem;
      margin: 0 0 1.5rem;
      padding-bottom: 0.85rem;
      border-bottom: 1px solid color-mix(in srgb, var(--brand) 12%, transparent);
    }
    .admin-nav a {
      text-decoration: none;
      font-weight: 600;
      font-size: 0.9rem;
      color: var(--ink-muted);
    }
    .admin-nav a.is-active,
    .admin-nav a:hover {
      color: var(--brand);
    }
  `,
})
export class AdminNavComponent {}
