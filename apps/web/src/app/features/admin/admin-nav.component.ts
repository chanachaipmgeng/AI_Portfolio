import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { ADMIN_NAV_ICONS } from '../../shared/icons';

@Component({
  selector: 'app-admin-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, TranslatePipe, ...ADMIN_NAV_ICONS],
  template: `
    <nav class="admin-nav" [attr.aria-label]="'admin.navAria' | translate:locale.locale()">
      <a routerLink="/admin" routerLinkActive="is-active" [routerLinkActiveOptions]="{ exact: true }">
        <svg lucideGauge [size]="15" aria-hidden="true"></svg>
        {{ 'admin.hub' | translate:locale.locale() }}
      </a>
      <a routerLink="/admin/projects" routerLinkActive="is-active">
        <svg lucideFolderKanban [size]="15" aria-hidden="true"></svg>
        {{ 'admin.projects' | translate:locale.locale() }}
      </a>
      <a routerLink="/admin/skills" routerLinkActive="is-active">
        <svg lucideTags [size]="15" aria-hidden="true"></svg>
        {{ 'admin.skills' | translate:locale.locale() }}
      </a>
      <a routerLink="/admin/media" routerLinkActive="is-active">
        <svg lucideImage [size]="15" aria-hidden="true"></svg>
        {{ 'admin.media' | translate:locale.locale() }}
      </a>
      <a routerLink="/admin/profile" routerLinkActive="is-active">
        <svg lucideUserCog [size]="15" aria-hidden="true"></svg>
        {{ 'admin.profile' | translate:locale.locale() }}
      </a>
    </nav>
  `,
  styles: `
    .admin-nav {
      display: grid;
      gap: 0.35rem;
      margin: 0 0 1rem;
    }
    .admin-nav a {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 0.55rem;
      text-decoration: none;
      font-weight: 600;
      font-size: 0.9rem;
      color: var(--ink-muted);
      padding: 0.55rem 0.75rem 0.55rem 1.1rem;
      border-radius: 0.35rem;
      transition: color 180ms ease, background 180ms ease, transform 180ms ease;
    }
    .admin-nav a::before {
      content: '';
      position: absolute;
      left: 0.2rem;
      top: 50%;
      width: 0.35rem;
      height: 0.35rem;
      border-radius: 50%;
      background: transparent;
      transform: translateY(-50%);
      transition: background 180ms ease, box-shadow 180ms ease;
    }
    .admin-nav a.is-active,
    .admin-nav a:hover {
      color: var(--brand);
      background: var(--accent-soft);
      transform: translateX(2px);
    }
    .admin-nav a.is-active::before {
      background: var(--accent);
      box-shadow: 0 0 12px color-mix(in srgb, var(--accent) 70%, transparent);
    }
    @media (max-width: 900px) {
      .admin-nav {
        display: flex;
        flex-wrap: wrap;
        gap: 0.45rem;
      }
      .admin-nav a {
        padding: 0.45rem 0.7rem;
      }
      .admin-nav a::before {
        display: none;
      }
    }
  `,
})
export class AdminNavComponent {
  readonly locale = inject(LocaleService);
}
