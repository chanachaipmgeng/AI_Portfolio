import {
  Directive,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  booleanAttribute,
  inject,
  input,
} from '@angular/core';

import { isHighContrast, preferReducedMotion } from './motion';

/** Pointer tilt + beam hotspot vars for project cards (modern style). */
@Directive({
  selector: '[appCardTilt]',
  standalone: true,
})
export class CardTiltDirective implements OnInit, OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);
  private frame = 0;
  private reduced = false;

  readonly enabled = input(true, { alias: 'appCardTilt', transform: booleanAttribute });
  readonly maxTilt = input(8);

  ngOnInit(): void {
    this.reduced = preferReducedMotion() || isHighContrast();
    const node = this.el.nativeElement;
    node.classList.add('vx-tilt', 'vx-beam');
    if (this.enabled() && !this.reduced) {
      node.classList.add('vx-tilt--enabled');
    }
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
  }

  @HostListener('pointermove', ['$event'])
  onMove(event: PointerEvent): void {
    if (this.reduced || !this.enabled()) {
      return;
    }
    if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) {
      return;
    }
    const node = this.el.nativeElement;
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    const max = this.maxTilt();
    const rotateY = (px - 0.5) * max * 2;
    const rotateX = (0.5 - py) * max * 2;

    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      node.style.setProperty('--tilt-x', `${rotateX.toFixed(2)}deg`);
      node.style.setProperty('--tilt-y', `${rotateY.toFixed(2)}deg`);
      node.style.setProperty('--tilt-mx', `${(px * 100).toFixed(1)}%`);
      node.style.setProperty('--tilt-my', `${(py * 100).toFixed(1)}%`);
      node.classList.add('is-tilting');
    });
  }

  @HostListener('pointerleave')
  onLeave(): void {
    const node = this.el.nativeElement;
    cancelAnimationFrame(this.frame);
    node.classList.remove('is-tilting');
    node.style.setProperty('--tilt-x', '0deg');
    node.style.setProperty('--tilt-y', '0deg');
  }
}
