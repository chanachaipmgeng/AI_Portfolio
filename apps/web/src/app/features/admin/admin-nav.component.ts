import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';

@Component({
  selector: 'app-admin-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, TranslatePipe],
  template: `
    <nav class="admin-nav" [attr.aria-label]="'admin.navAria' | translate:locale.locale()">
      <a routerLink="/admin" routerLinkActive="is-active" [routerLinkActiveOptions]="{ exact: true }"
        >{{ 'admin.hub' | translate:locale.locale() }}</a
      >
      <a routerLink="/admin/projects" routerLinkActive="is-active">{{
        'admin.projects' | translate:locale.locale()
      }}</a>
      <a routerLink="/admin/skills" routerLinkActive="is-active">{{
        'admin.skills' | translate:locale.locale()
      }}</a>
      <a routerLink="/admin/media" routerLinkActive="is-active">{{
        'admin.media' | translate:locale.locale()
      }}</a>
      <a routerLink="/admin/profile" routerLinkActive="is-active">{{
        'admin.profile' | translate:locale.locale()
      }}</a>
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
export class AdminNavComponent {
  readonly locale = inject(LocaleService);
}
