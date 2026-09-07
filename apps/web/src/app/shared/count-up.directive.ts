import { Directive, ElementRef, OnDestroy, OnInit, input } from '@angular/core';

import { preferReducedMotion } from './motion';

function coerceMs(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (value === '' || value === true || value == null) {
    return fallback;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Animates a numeric prefix in textContent (e.g. "35%", "3.2x") when revealed.
 * Pair with appReveal on an ancestor, or set the host itself as the trigger.
 */
@Directive({
  selector: '[appCountUp]',
  standalone: true,
})
export class CountUpDirective implements OnInit, OnDestroy {
  /** Duration in ms. */
  readonly appCountUp = input(900, { transform: (v: unknown) => coerceMs(v, 900) });

  private observer: IntersectionObserver | null = null;
  private raf = 0;
  private targetText = '';
  private started = false;

  constructor(private readonly el: ElementRef<HTMLElement>) {}

  ngOnInit(): void {
    const node = this.el.nativeElement;
    this.targetText = (node.textContent ?? '').trim();
    if (!this.targetText) {
      return;
    }

    const parsed = parseNumericPrefix(this.targetText);
    if (!parsed) {
      return;
    }

    if (preferReducedMotion()) {
      node.textContent = this.targetText;
      return;
    }

    node.textContent = formatValue(0, parsed);

    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !this.started) {
            this.started = true;
            this.animate(parsed);
            this.observer?.unobserve(node);
          }
        }
      },
      { threshold: 0.4 },
    );
    this.observer.observe(node);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (this.raf) {
      cancelAnimationFrame(this.raf);
    }
  }

  private animate(parsed: ParsedNumber): void {
    const node = this.el.nativeElement;
    const duration = Math.max(200, this.appCountUp());
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = parsed.value * eased;
      node.textContent = formatValue(current, parsed);
      if (t < 1) {
        this.raf = requestAnimationFrame(tick);
      } else {
        node.textContent = this.targetText;
      }
    };
    this.raf = requestAnimationFrame(tick);
  }
}

interface ParsedNumber {
  value: number;
  decimals: number;
  suffix: string;
  prefix: string;
}

function parseNumericPrefix(text: string): ParsedNumber | null {
  const match = text.match(/^([^0-9\-]*?)(-?\d+(?:\.\d+)?)(.*)$/);
  if (!match) {
    return null;
  }
  const [, prefix = '', num = '', suffix = ''] = match;
  const value = Number(num);
  if (!Number.isFinite(value)) {
    return null;
  }
  const decimals = num.includes('.') ? (num.split('.')[1]?.length ?? 0) : 0;
  return { value, decimals, suffix, prefix };
}

function formatValue(current: number, parsed: ParsedNumber): string {
  const fixed = parsed.decimals > 0 ? current.toFixed(parsed.decimals) : String(Math.round(current));
  return `${parsed.prefix}${fixed}${parsed.suffix}`;
}
