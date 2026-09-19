import { Component, inject } from '@angular/core';

import { ToastService } from './toast.service';

@Component({
  selector: 'app-toast-host',
  standalone: true,
  template: `
    <div class="toast-host" aria-live="polite" aria-relevant="additions">
      @for (toast of toasts.toasts(); track toast.id) {
        <p class="toast" [attr.data-tone]="toast.tone" role="status">{{ toast.message }}</p>
      }
    </div>
  `,
  styles: [
    `
      .toast-host {
        position: fixed;
        left: 50%;
        bottom: calc(1.25rem + env(safe-area-inset-bottom, 0px));
        z-index: 60;
        display: grid;
        gap: 0.45rem;
        width: min(24rem, calc(100vw - 2rem));
        transform: translateX(-50%);
        pointer-events: none;
      }

      .toast {
        margin: 0;
        padding: 0.65rem 0.85rem;
        background: var(--brand);
        color: var(--on-brand);
        font-size: 0.85rem;
        font-weight: 600;
        box-shadow: var(--shadow-soft);
        border-left: 3px solid var(--accent);
      }

      .toast[data-tone='success'] {
        border-left-color: var(--accent);
      }

      @media (max-width: 719px) {
        .toast-host {
          bottom: calc(4.6rem + env(safe-area-inset-bottom, 0px));
        }
      }
    `,
  ],
})
export class ToastHostComponent {
  readonly toasts = inject(ToastService);
}
