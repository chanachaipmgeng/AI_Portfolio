import { Directive, ElementRef, OnDestroy, OnInit, input } from '@angular/core';

import { preferReducedMotion } from './motion';

export type RevealVariant = 'up' | 'scale' | 'slide-left' | 'slide-right' | 'blur' | 'clip';

const VARIANT_CLASS: Record<RevealVariant, string> = {
  up: '',
  scale: 'reveal--scale',
  'slide-left': 'reveal--slide-left',
  'slide-right': 'reveal--slide-right',
  blur: 'reveal--blur',
  clip: 'reveal--clip',
};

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
 * Use `[appRevealVariant]="'scale'"` for motion variety (default fade-up).
 * Fail-open: already-visible nodes and a 1.2s timeout still reveal (print/crawlers).
 */
@Directive({
  selector: '[appReveal]',
  standalone: true,
})
export class RevealDirective implements OnInit, OnDestroy {
  readonly appRevealDelay = input(0, { transform: coerceDelay });
  readonly appRevealVariant = input<RevealVariant>('up');

  private observer: IntersectionObserver | null = null;
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly el: ElementRef<HTMLElement>) {}

  ngOnInit(): void {
    const node = this.el.nativeElement;
    node.classList.add('reveal');
    const variantClass = VARIANT_CLASS[this.appRevealVariant()] ?? '';
    if (variantClass) {
      node.classList.add(variantClass);
    }
    const delay = this.appRevealDelay();
    if (delay > 0) {
      node.style.setProperty('--reveal-delay', `${delay}ms`);
    }

    if (preferReducedMotion() || this.alreadyVisible(node)) {
      node.classList.add('is-revealed');
      return;
    }

    const reveal = (): void => {
      node.classList.add('is-revealed');
      this.clearFallback();
      this.observer?.unobserve(node);
    };

    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            reveal();
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    this.observer.observe(node);
    this.fallbackTimer = setTimeout(reveal, 1200);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.clearFallback();
  }

  private alreadyVisible(node: HTMLElement): boolean {
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      return false;
    }
    const viewHeight = window.innerHeight || document.documentElement.clientHeight;
    return rect.top < viewHeight * 0.92 && rect.bottom > 0;
  }

  private clearFallback(): void {
    if (this.fallbackTimer) {
      clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
  }
}
