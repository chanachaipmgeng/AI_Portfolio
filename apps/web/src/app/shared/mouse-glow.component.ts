import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import { ContrastService } from '../core/contrast.service';
import { ThemeService } from '../core/theme.service';
import { preferReducedMotion } from './motion';

/** Soft indigo radial that follows the pointer (desktop, modern style only). */
@Component({
  selector: 'app-mouse-glow',
  standalone: true,
  template: `
    @if (enabled()) {
      <div
        class="mouse-glow"
        [class.mouse-glow--active]="active()"
        [style.--mx.px]="x()"
        [style.--my.px]="y()"
        aria-hidden="true"
      ></div>
    }
  `,
  styles: `
    :host {
      pointer-events: none;
      position: fixed;
      inset: 0;
      z-index: 1;
    }
    .mouse-glow {
      position: absolute;
      left: var(--mx, 50%);
      top: var(--my, 40%);
      width: 34rem;
      height: 34rem;
      translate: -50% -50%;
      border-radius: 999px;
      background: radial-gradient(
        circle,
        color-mix(in srgb, var(--accent-deep) 28%, transparent) 0%,
        color-mix(in srgb, var(--accent) 10%, transparent) 35%,
        transparent 68%
      );
      mix-blend-mode: screen;
      filter: blur(8px);
      opacity: 0;
      transition:
        opacity 0.5s ease,
        left 0.2s linear,
        top 0.2s linear;
    }
    .mouse-glow--active {
      opacity: 1;
    }
    :host-context(html[data-theme='light']) .mouse-glow {
      mix-blend-mode: multiply;
    }
    :host-context(html[data-theme='light']) .mouse-glow--active {
      opacity: 0.55;
    }
  `,
})
export class MouseGlowComponent {
  private readonly router = inject(Router);
  private readonly theme = inject(ThemeService);
  private readonly contrast = inject(ContrastService);

  readonly x = signal(0);
  readonly y = signal(0);
  readonly active = signal(false);

  private readonly onAdmin = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(() => this.router.url.split('?')[0]?.startsWith('/admin') ?? false),
      startWith(this.router.url.split('?')[0]?.startsWith('/admin') ?? false),
    ),
    { initialValue: false },
  );

  readonly enabled = computed(() => {
    if (this.onAdmin() || preferReducedMotion()) {
      return false;
    }
    if (this.contrast.highContrast()) {
      return false;
    }
    const style = this.theme.style();
    return style === 'modern';
  });

  @HostListener('document:pointermove', ['$event'])
  onMove(event: PointerEvent): void {
    if (!this.enabled()) {
      this.active.set(false);
      return;
    }
    if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) {
      this.active.set(false);
      return;
    }
    this.x.set(event.clientX);
    this.y.set(event.clientY);
    this.active.set(true);
  }
}
