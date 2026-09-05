import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

@Component({
  selector: 'app-coming-soon-page',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="soon">
      <h1>{{ title() }}</h1>
      <p>{{ blurb() }}</p>
      <a routerLink="/">Back to work</a>
    </section>
  `,
  styles: `
    .soon {
      max-width: 40rem;
      margin: 0 auto;
      padding: 4rem 1.25rem;
    }
    h1 {
      font-family: "Fraunces", Georgia, serif;
      font-size: clamp(2rem, 4vw, 2.8rem);
      margin: 0 0 0.75rem;
    }
    p {
      color: var(--ink-muted);
      line-height: 1.6;
    }
    a {
      color: var(--accent);
      font-weight: 600;
    }
  `,
})
export class ComingSoonPage {
  private readonly route = inject(ActivatedRoute);
  readonly title = toSignal(
    this.route.data.pipe(map((d) => (d['title'] as string) ?? 'Coming soon')),
    { initialValue: 'Coming soon' },
  );
  readonly blurb = toSignal(
    this.route.data.pipe(map((d) => (d['blurb'] as string) ?? '')),
    { initialValue: '' },
  );
}
