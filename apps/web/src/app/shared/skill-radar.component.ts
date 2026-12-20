import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import { LocaleService } from '../core/locale.service';

export interface SkillRadarAxis {
  label: string;
  /** Relative strength 0–1. */
  value: number;
}

interface RadarPoint {
  x: number;
  y: number;
}

@Component({
  selector: 'app-skill-radar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (axes().length >= 3) {
      <figure class="radar">
        <div class="radar__sweep" aria-hidden="true"></div>
        <svg
          class="radar__svg"
          viewBox="-36 0 312 240"
          role="img"
          [attr.aria-label]="ariaLabel()"
        >
          @for (ring of rings; track ring) {
            <polygon class="radar__ring" [attr.points]="ringPoints(ring)" />
          }
          @for (spoke of spokeLines(); track spoke.label; let i = $index) {
            <line
              class="radar__spoke"
              [class.radar__spoke--hot]="hovered() === i"
              [attr.x1]="cx"
              [attr.y1]="cy"
              [attr.x2]="spoke.x"
              [attr.y2]="spoke.y"
            />
          }
          <polygon class="radar__area" [attr.points]="areaPoints()" />
          <polygon class="radar__outline" [attr.points]="areaPoints()" />
          @for (vertex of vertices(); track vertex.label; let i = $index) {
            <circle
              class="radar__dot"
              [attr.cx]="vertex.x"
              [attr.cy]="vertex.y"
              r="4"
              tabindex="0"
              (mouseenter)="hovered.set(i)"
              (mouseleave)="hovered.set(null)"
              (focus)="hovered.set(i)"
              (blur)="hovered.set(null)"
            >
              <title>{{ vertex.label }}</title>
            </circle>
          }
          @for (label of labelPositions(); track label.text) {
            <text
              class="radar__label"
              [attr.x]="label.x"
              [attr.y]="label.y"
              [attr.text-anchor]="label.anchor"
              dominant-baseline="middle"
            >
              {{ label.text }}
            </text>
          }
        </svg>
        @if (tip(); as tip) {
          <div class="radar__tip" [style.left.%]="tip.left" [style.top.%]="tip.top">
            {{ locale.t('profile.radarTip', { label: tip.label, value: tip.value }) }}
          </div>
        }
        <figcaption class="radar__caption visually-hidden">
          <ul>
            @for (axis of axes(); track axis.label) {
              <li>{{ axis.label }}: {{ percent(axis.value) }}%</li>
            }
          </ul>
        </figcaption>
      </figure>
    }
  `,
  styles: `
    .radar {
      position: relative;
      margin: 0;
      max-width: 20rem;
    }

    
      .radar__sweep {
        position: absolute;
        top: 50%;
        left: 50%;
        /* 65% of the 240-unit plot, rescaled for the 312-unit label-safe viewBox */
        width: 50%;
        aspect-ratio: 1;
        border-radius: 50%;
        background: conic-gradient(from 0deg, transparent 55%, color-mix(in srgb, var(--accent) 45%, transparent) 100%);
        animation: radar-spin 3s linear infinite;
        pointer-events: none;
        z-index: 1;
        mix-blend-mode: plus-lighter;
        transform: translate(-50%, -50%);
      }

      @keyframes radar-spin {
        from { transform: translate(-50%, -50%) rotate(0deg); }
        to { transform: translate(-50%, -50%) rotate(360deg); }
      }
      
      .radar__svg {

      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
    }

    .radar__ring {
      fill: none;
      stroke: color-mix(in srgb, var(--line) 85%, transparent);
      stroke-width: 1;
    }

    .radar__spoke--hot {
      stroke: var(--accent);
      stroke-width: 1.6;
    }

    .radar__tip {
      position: absolute;
      z-index: 2;
      transform: translate(-50%, -130%);
      padding: 0.2rem 0.45rem;
      border-radius: 999px;
      background: var(--panel);
      border: 1px solid var(--line);
      font-size: 0.72rem;
      white-space: nowrap;
      pointer-events: none;
    }

    .radar__spoke {
      stroke: color-mix(in srgb, var(--line) 70%, transparent);
      stroke-width: 1;
    }

    .radar__area {
      fill: color-mix(in srgb, var(--accent) 28%, transparent);
      stroke: none;
      transform-origin: 120px 120px;
      animation: radar-in 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    .radar__outline {
      fill: none;
      stroke: var(--accent);
      stroke-width: 1.5;
      stroke-linejoin: round;
      transform-origin: 120px 120px;
      animation: radar-in 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    .radar__dot {
      fill: var(--accent);
    }

    .radar__label {
      fill: var(--ink-muted);
      font-family: "Sora", system-ui, sans-serif;
      font-size: 9.5px;
      font-weight: 600;
      letter-spacing: 0.02em;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    @media (prefers-reduced-motion: reduce) {
      .radar__area,
      .radar__outline {
        animation: none;
      }
    }

    @keyframes radar-in {
      from {
        opacity: 0;
        transform: scale(0.86);
      }
      to {
        opacity: 1;
        transform: scale(1);
      }
    }
  `,
})
export class SkillRadarComponent {
  readonly axes = input.required<SkillRadarAxis[]>();
  readonly ariaLabel = input('Skill strength by discipline');
  readonly locale = inject(LocaleService);
  readonly hovered = signal<number | null>(null);
  readonly tip = computed(() => {
    const index = this.hovered();
    if (index == null) {
      return null;
    }
    const vertex = this.vertices()[index];
    const axis = this.axes()[index];
    if (!vertex || !axis) {
      return null;
    }
    return {
      label: axis.label,
      value: Math.round(axis.value * 100),
      left: (vertex.x / 240) * 100,
      top: (vertex.y / 240) * 100,
    };
  });

  readonly cx = 120;
  readonly cy = 120;
  readonly radius = 78;
  readonly rings = [0.25, 0.5, 0.75, 1] as const;

  readonly spokeLines = computed(() =>
    this.axes().map((axis, i) => {
      const point = this.pointAt(1, i, this.axes().length);
      return { label: axis.label, ...point };
    }),
  );

  readonly vertices = computed(() =>
    this.axes().map((axis, i) => ({
      label: axis.label,
      ...this.pointAt(this.clamp01(axis.value), i, this.axes().length),
    })),
  );

  readonly labelPositions = computed(() => {
    const n = this.axes().length;
    return this.axes().map((axis, i) => {
      const point = this.pointAt(1.28, i, n);
      const angle = this.angleFor(i, n);
      let anchor: 'start' | 'middle' | 'end' = 'middle';
      if (Math.cos(angle) > 0.35) {
        anchor = 'start';
      } else if (Math.cos(angle) < -0.35) {
        anchor = 'end';
      }
      return { text: axis.label, x: point.x, y: point.y, anchor };
    });
  });

  ringPoints(scale: number): string {
    return this.polygon(scale, this.axes().length);
  }

  areaPoints(): string {
    const n = this.axes().length;
    return this.axes()
      .map((axis, i) => this.pointAt(this.clamp01(axis.value), i, n))
      .map((p) => `${p.x},${p.y}`)
      .join(' ');
  }

  percent(value: number): number {
    return Math.round(this.clamp01(value) * 100);
  }

  private polygon(scale: number, n: number): string {
    return Array.from({ length: n }, (_, i) => this.pointAt(scale, i, n))
      .map((p) => `${p.x},${p.y}`)
      .join(' ');
  }

  private pointAt(scale: number, index: number, n: number): RadarPoint {
    const angle = this.angleFor(index, n);
    const r = this.radius * scale;
    return {
      x: +(this.cx + r * Math.cos(angle)).toFixed(2),
      y: +(this.cy + r * Math.sin(angle)).toFixed(2),
    };
  }

  /** Start at top (-90°) and go clockwise. */
  private angleFor(index: number, n: number): number {
    return -Math.PI / 2 + (index * 2 * Math.PI) / n;
  }

  private clamp01(value: number): number {
    if (!Number.isFinite(value)) {
      return 0;
    }
    return Math.min(1, Math.max(0, value));
  }
}
