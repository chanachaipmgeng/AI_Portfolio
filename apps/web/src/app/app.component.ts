import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  readonly brand = 'AI Portfolio';

  private readonly router = inject(Router);

  /** Hide on chat (already there) and admin CMS. */
  readonly showAskAi = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => this.askAiVisible(this.router.url)),
      startWith(this.askAiVisible(this.router.url)),
    ),
    { initialValue: true },
  );

  private askAiVisible(url: string): boolean {
    const path = url.split('?')[0] ?? url;
    return !path.startsWith('/chat') && !path.startsWith('/admin');
  }
}
