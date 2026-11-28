import { Component } from '@angular/core';

/**
 * Three large soft color fields that drift behind public pages.
 * Colors follow `--accent` / `--accent-deep` / `--accent-ice` (hue-shifted
 * so the fields stay distinct when the accent changes). Static under
 * reduced motion; hidden for high contrast, forced colors, and print.
 * The shell omits this on `/admin/**`.
 */
@Component({
  selector: 'app-mesh-field',
  standalone: true,
  host: { 'aria-hidden': 'true' },
  template: `
    <div class="mesh">
      <span class="mesh__orb mesh__orb--a"></span>
      <span class="mesh__orb mesh__orb--b"></span>
      <span class="mesh__orb mesh__orb--c"></span>
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      z-index: -2;
      inset: 0;
      pointer-events: none;
      overflow: hidden;
      /* Dark: tint the near-black field. Kept dim so muted ink stays above ~4.5:1. */
      --mesh-a: 0.5;
      --mesh-b: 0.44;
      --mesh-c: 0.46;
      --mesh-blur: 40px;
      --mesh-core-a: var(--accent);
      --mesh-mid-a: color-mix(in srgb, var(--accent) 62%, transparent);
      --mesh-core-b: var(--accent-ice);
      --mesh-mid-b: color-mix(in srgb, var(--accent-ice) 55%, transparent);
      --mesh-core-c: var(--accent-deep);
      --mesh-mid-c: color-mix(in srgb, var(--accent-deep) 58%, transparent);
    }

    :host-context(html[data-theme='light']) {
      /* Opaque pastels. Centers stay inside the viewport so the three hues read,
         and stay light enough for muted ink (about 4.5:1). */
      --mesh-a: 0.82;
      --mesh-b: 0.78;
      --mesh-c: 0.8;
      --mesh-blur: 32px;
      --mesh-core-a: color-mix(in srgb, var(--accent) 28%, white);
      --mesh-mid-a: color-mix(in srgb, var(--accent) 16%, transparent);
      --mesh-core-b: color-mix(in srgb, var(--accent-ice) 34%, white);
      --mesh-mid-b: color-mix(in srgb, var(--accent-ice) 16%, transparent);
      --mesh-core-c: color-mix(in srgb, var(--accent-deep) 30%, white);
      --mesh-mid-c: color-mix(in srgb, var(--accent-deep) 16%, transparent);
    }

    /* Simple stays a flat surface — a hint of color, not a second theme. */
    :host-context(html[data-style='simple']) {
      --mesh-a: 0.22;
      --mesh-b: 0.16;
      --mesh-c: 0.12;
      --mesh-blur: 88px;
    }

    :host-context(html[data-style='simple'][data-theme='light']) {
      --mesh-a: 0.2;
      --mesh-b: 0.14;
      --mesh-c: 0.1;
    }

    :host-context(html[data-contrast='high']) {
      display: none;
    }

    .mesh {
      position: absolute;
      inset: 0;
    }

    .mesh__orb {
      position: absolute;
      border-radius: 50%;
      filter: blur(var(--mesh-blur)) hue-rotate(var(--mesh-hue, 0deg));
      will-change: transform;
    }

    .mesh__orb--a {
      width: 46vw;
      height: 46vw;
      left: -4vw;
      top: -8vw;
      opacity: var(--mesh-a);
      background: radial-gradient(
        circle,
        var(--mesh-core-a) 0%,
        var(--mesh-mid-a) 46%,
        transparent 72%
      );
    }

    .mesh__orb--b {
      --mesh-hue: 78deg;
      width: 48vw;
      height: 48vw;
      right: -6vw;
      top: 6vh;
      opacity: var(--mesh-b);
      background: radial-gradient(
        circle,
        var(--mesh-core-b) 0%,
        var(--mesh-mid-b) 48%,
        transparent 74%
      );
    }

    .mesh__orb--c {
      --mesh-hue: -72deg;
      width: 62vw;
      height: 46vw;
      left: 22vw;
      bottom: -6vh;
      opacity: var(--mesh-c);
      background: radial-gradient(
        circle,
        var(--mesh-core-c) 0%,
        var(--mesh-mid-c) 46%,
        transparent 72%
      );
    }

    @media (prefers-reduced-motion: no-preference) {
      .mesh__orb--a {
        animation: mesh-drift-a 32s ease-in-out infinite;
      }

      .mesh__orb--b {
        animation: mesh-drift-b 40s ease-in-out infinite;
      }

      .mesh__orb--c {
        animation: mesh-drift-c 48s ease-in-out infinite;
      }

      :host-context(html[data-style='simple']) .mesh__orb {
        animation-duration: 64s;
      }
    }

    @media (prefers-contrast: more), (forced-colors: active) {
      :host {
        display: none;
      }
    }

    @media print {
      :host {
        display: none;
      }
    }

    @keyframes mesh-drift-a {
      0%,
      100% {
        transform: translate3d(0, 0, 0) scale(1);
      }
      40% {
        transform: translate3d(12%, 8%, 0) scale(1.08);
      }
      70% {
        transform: translate3d(4%, 14%, 0) scale(0.96);
      }
    }

    @keyframes mesh-drift-b {
      0%,
      100% {
        transform: translate3d(0, 0, 0) scale(1);
      }
      35% {
        transform: translate3d(-12%, 10%, 0) scale(1.1);
      }
      72% {
        transform: translate3d(-6%, -8%, 0) scale(0.94);
      }
    }

    @keyframes mesh-drift-c {
      0%,
      100% {
        transform: translate3d(0, 0, 0) scale(1);
      }
      45% {
        transform: translate3d(-10%, -12%, 0) scale(1.06);
      }
      75% {
        transform: translate3d(8%, -4%, 0) scale(0.95);
      }
    }
  `,
})
export class MeshFieldComponent {}
