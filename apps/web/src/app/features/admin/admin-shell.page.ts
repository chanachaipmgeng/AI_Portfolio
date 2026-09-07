import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

import { AuthService } from '../../core/auth.service';
import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { ADMIN_SHELL_ICONS } from '../../shared/icons';
import { AdminNavComponent } from './admin-nav.component';

@Component({
  selector: 'app-admin-shell-page',
  standalone: true,
  imports: [RouterOutlet, RouterLink, AdminNavComponent, TranslatePipe, ...ADMIN_SHELL_ICONS],
  templateUrl: './admin-shell.page.html',
  styleUrl: './admin-shell.page.scss',
})
export class AdminShellPage {
  private readonly auth = inject(AuthService);
  readonly locale = inject(LocaleService);

  logout(): void {
    this.auth.clear();
    location.href = '/admin/login';
  }
}
