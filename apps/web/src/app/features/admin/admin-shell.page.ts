import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

import { AuthService } from '../../core/auth.service';
import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { ADMIN_SHELL_ICONS } from '../../shared/icons';
import { AdminApi } from './admin.api';
import { AdminNavComponent } from './admin-nav.component';

@Component({
  selector: 'app-admin-shell-page',
  standalone: true,
  imports: [RouterOutlet, RouterLink, AdminNavComponent, TranslatePipe, ...ADMIN_SHELL_ICONS],
  templateUrl: './admin-shell.page.html',
  styleUrl: './admin-shell.page.scss',
})
export class AdminShellPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly adminApi = inject(AdminApi);
  readonly locale = inject(LocaleService);
  readonly syncFailedCount = signal(0);

  ngOnInit(): void {
    this.adminApi.listProjects().subscribe({
      next: (res) => {
        this.syncFailedCount.set(
          res.items.filter((p) => p.neo4jSyncStatus === 'FAILED').length,
        );
      },
    });
  }

  logout(): void {
    this.auth.clear();
    location.href = '/admin/login';
  }
}
