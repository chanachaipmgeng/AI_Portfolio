import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { LucideActivity, LucideRefreshCw } from '@lucide/angular';

import { AiCoreStatus, EcosystemApi } from '../core/ecosystem.api';
import { LocaleService } from '../core/locale.service';
import { TranslatePipe } from '../core/translate.pipe';

/** Live health of the shared ai-core-service, shown on its case study. */
@Component({
  selector: 'app-ai-core-status',
  standalone: true,
  imports: [TranslatePipe, LucideActivity, LucideRefreshCw],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="core-status" [attr.aria-label]="'ecosystem.title' | translate: locale.locale()">
      <header class="core-status__head">
        <h2 class="icon-inline">
          <svg lucideActivity [size]="16" aria-hidden="true"></svg>
          {{ 'ecosystem.title' | translate: locale.locale() }}
        </h2>
        <button
          type="button"
          class="core-status__refresh icon-inline"
          (click)="load()"
          [disabled]="loading()"
          [attr.aria-label]="'ecosystem.refresh' | translate: locale.locale()"
        >
          <svg lucideRefreshCw [size]="14" aria-hidden="true"></svg>
        </button>
      </header>
      @if (status(); as s) {
        @if (!s.enabled) {
          <p class="core-status__note">{{ 'ecosystem.off' | translate: locale.locale() }}</p>
        } @else {
          <p class="core-status__note" role="status">
            <span class="dot" [class.dot--up]="s.ok" [class.dot--down]="!s.ok" aria-hidden="true"></span>
            {{ (s.ok ? 'ecosystem.connected' : 'ecosystem.degraded') | translate: locale.locale() }}
          </p>
          <ul class="core-status__grid">
            @for (p of s.processes; track p.id) {
              <li class="core-status__proc" [attr.data-state]="p.state">
                <span class="dot" [class.dot--up]="p.state === 'up'" [class.dot--down]="p.state === 'down'" aria-hidden="true"></span>
                <strong>{{ p.id }}</strong>
                <span class="core-status__state">{{ 'ecosystem.state.' + p.state | translate: locale.locale() }}</span>
                @if (p.latencyMs !== null && p.latencyMs !== undefined && p.state !== 'down') {
                  <span class="core-status__ms">{{ p.latencyMs }} ms</span>
                }
              </li>
            }
          </ul>
          @if (s.routed.length) {
            <p class="core-status__routed">
              {{ 'ecosystem.routed' | translate: locale.locale() }} {{ s.routed.join(' · ') }}
            </p>
          }
        }
      } @else if (failed()) {
        <p class="core-status__note">{{ 'ecosystem.unavailable' | translate: locale.locale() }}</p>
      } @else {
        <p class="core-status__note">{{ 'ecosystem.loading' | translate: locale.locale() }}</p>
      }
    </section>
  `,
  styles: `
    .core-status {
      display: grid;
      gap: 0.6rem;
      padding: 0.9rem 1rem;
      border: 1px solid color-mix(in srgb, var(--brand) 12%, transparent);
      border-radius: 10px;
      background: var(--panel);
    }
    .core-status__head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    h2 {
      margin: 0;
      font-size: 0.95rem;
      display: inline-flex;
      gap: 0.4rem;
      align-items: center;
      color: var(--brand);
    }
    h2 svg { color: var(--accent); }
    .core-status__refresh {
      border: 0;
      background: transparent;
      color: var(--ink-muted);
      cursor: pointer;
      padding: 0.25rem;
      border-radius: 6px;
    }
    .core-status__refresh:hover:not(:disabled) { color: var(--accent); }
    .core-status__note,
    .core-status__routed {
      margin: 0;
      font-size: 0.85rem;
      color: var(--ink-muted);
      display: flex;
      gap: 0.45rem;
      align-items: center;
    }
    .core-status__grid {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
      gap: 0.5rem;
    }
    .core-status__proc {
      display: grid;
      grid-template-columns: auto 1fr;
      column-gap: 0.45rem;
      align-items: center;
      padding: 0.5rem 0.65rem;
      border-radius: 8px;
      background: color-mix(in srgb, var(--accent) 6%, var(--surface));
      font-size: 0.82rem;
    }
    .core-status__proc strong { text-transform: capitalize; color: var(--brand); }
    .core-status__state,
    .core-status__ms { grid-column: 2; color: var(--ink-muted); }
    .dot {
      width: 0.55rem;
      height: 0.55rem;
      border-radius: 50%;
      background: var(--ink-muted);
      display: inline-block;
    }
    .dot--up { background: #16a34a; }
    .dot--down { background: #dc2626; }
  `,
})
export class AiCoreStatusComponent implements OnInit {
  private readonly api = inject(EcosystemApi);
  readonly locale = inject(LocaleService);

  readonly status = signal<AiCoreStatus | null>(null);
  readonly failed = signal(false);
  readonly loading = signal(false);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.aiCoreStatus().subscribe({
      next: (s) => {
        this.status.set(s);
        this.failed.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }
}
