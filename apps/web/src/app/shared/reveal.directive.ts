import { Directive, ElementRef, OnDestroy, OnInit, input } from '@angular/core';

import { preferReducedMotion } from './motion';

function coerceDelay(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (value === '' || value === true || value == null) {
    return 0;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * IntersectionObserver reveal — adds `.reveal` then `.is-revealed` once in view.
 * Use `[appRevealDelay]="120"` (ms) for stagger.
 */
@Directive({
  selector: '[appReveal]',
  standalone: true,
})
export class RevealDirective implements OnInit, OnDestroy {
  readonly appRevealDelay = input(0, { transform: coerceDelay });

  private observer: IntersectionObserver | null = null;

  constructor(private readonly el: ElementRef<HTMLElement>) {}

  ngOnInit(): void {
    const node = this.el.nativeElement;
    node.classList.add('reveal');
    const delay = this.appRevealDelay();
    if (delay > 0) {
      node.style.setProperty('--reveal-delay', `${delay}ms`);
    }

    if (preferReducedMotion()) {
      node.classList.add('is-revealed');
      return;
    }

    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            node.classList.add('is-revealed');
            this.observer?.unobserve(node);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    this.observer.observe(node);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.observer = null;
  }
}
