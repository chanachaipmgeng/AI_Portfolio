import { Component, HostListener, input, output } from '@angular/core';

@Component({
  selector: 'app-lightbox',
  standalone: true,
  template: `
    <div
      class="lightbox"
      role="dialog"
      aria-modal="true"
      [attr.aria-label]="label()"
      (click)="closed.emit()"
    >
      <button type="button" class="lightbox__close" (click)="closed.emit(); $event.stopPropagation()">
        {{ closeLabel() }}
      </button>
      <figure class="lightbox__figure" (click)="$event.stopPropagation()">
        <img [src]="url()" [alt]="alt()" />
        @if (caption()) {
          <figcaption>{{ caption() }}</figcaption>
        }
      </figure>
    </div>
  `,
  styles: [
    `
      .lightbox {
        position: fixed;
        inset: 0;
        z-index: 80;
        display: grid;
        place-items: center;
        padding: 1.25rem;
        background: color-mix(in srgb, var(--brand) 72%, transparent);
      }

      .lightbox__close {
        position: absolute;
        top: 1rem;
        right: 1rem;
        margin: 0;
        padding: 0.45rem 0.75rem;
        border: 0;
        background: var(--panel);
        color: var(--brand);
        font: inherit;
        font-weight: 600;
        cursor: pointer;
      }

      .lightbox__figure {
        margin: 0;
        max-width: min(56rem, 100%);
        max-height: calc(100vh - 2.5rem);
        overflow: auto;
        background: var(--panel);
        padding: 0.75rem;

        img {
          display: block;
          width: 100%;
          height: auto;
          max-height: calc(100vh - 6rem);
          object-fit: contain;
        }

        figcaption {
          margin-top: 0.65rem;
          color: var(--ink-muted);
          font-size: 0.9rem;
        }
      }
    `,
  ],
})
export class LightboxComponent {
  readonly url = input.required<string>();
  readonly alt = input('');
  readonly caption = input<string | null | undefined>(null);
  readonly label = input('Image');
  readonly closeLabel = input('Close');
  readonly closed = output<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }
}
