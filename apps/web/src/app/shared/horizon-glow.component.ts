import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  input,
  viewChild,
} from '@angular/core';

import { preferReducedMotion } from './motion';

interface Particle {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  speedX: number;
  alpha: number;
}

/** Rising indigo particles + horizon hairline under hero visuals. */
@Component({
  selector: 'app-horizon-glow',
  standalone: true,
  template: `
    <div class="horizon" aria-hidden="true">
      <div class="horizon__pulse"></div>
      <canvas #canvas class="horizon__canvas"></canvas>
      <div class="horizon__line"></div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .horizon {
      position: relative;
      display: flex;
      height: 260px;
      width: 100%;
      flex-direction: column;
      justify-content: flex-end;
      overflow: hidden;
      user-select: none;
      pointer-events: none;
    }
    .horizon__pulse {
      position: absolute;
      bottom: 0;
      left: 50%;
      height: 200px;
      width: min(750px, 100%);
      translate: -50% 0;
      background: radial-gradient(
        ellipse at bottom,
        color-mix(in srgb, var(--accent) 32%, transparent) 0%,
        color-mix(in srgb, var(--accent) 8%, transparent) 45%,
        transparent 75%
      );
      animation: pulse-horizon 6s ease-in-out infinite;
    }
    .horizon__canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      mask-image: radial-gradient(ellipse at bottom, black 30%, transparent 70%);
      -webkit-mask-image: radial-gradient(ellipse at bottom, black 30%, transparent 70%);
    }
    .horizon__line {
      position: relative;
      height: 1px;
      width: 100%;
      background: linear-gradient(to right, transparent, var(--accent), transparent);
      opacity: 0.9;
      box-shadow: 0 0 20px 2px color-mix(in srgb, var(--accent) 80%, transparent);
    }
    @media (prefers-reduced-motion: reduce) {
      .horizon__pulse {
        animation: none;
      }
    }
  `,
})
export class HorizonGlowComponent implements AfterViewInit, OnDestroy {
  readonly count = input(65);
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private ctx: CanvasRenderingContext2D | null = null;
  private particles: Particle[] = [];
  private width = 0;
  private height = 0;
  private frame = 0;
  private running = false;
  private resizeObserver?: ResizeObserver;
  private visibilityObserver?: IntersectionObserver;

  ngAfterViewInit(): void {
    if (typeof window === 'undefined' || preferReducedMotion()) {
      return;
    }

    const canvas = this.canvasRef().nativeElement;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) {
      return;
    }

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.particles = Array.from({ length: this.count() }, () => this.createParticle(false));

    this.visibilityObserver = new IntersectionObserver(([entry]) =>
      entry.isIntersecting ? this.start() : this.stop(),
    );
    this.visibilityObserver.observe(canvas);
  }

  ngOnDestroy(): void {
    this.stop();
    this.resizeObserver?.disconnect();
    this.visibilityObserver?.disconnect();
  }

  private resize(): void {
    const canvas = this.canvasRef().nativeElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = canvas.offsetWidth;
    this.height = canvas.offsetHeight;
    canvas.width = this.width * dpr;
    canvas.height = this.height * dpr;
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private createParticle(atHorizon: boolean): Particle {
    return {
      x: this.width * 0.15 + Math.random() * this.width * 0.7,
      y: atHorizon ? this.height : Math.random() * this.height,
      radius: Math.random() * 1.5 + 0.8,
      speedY: Math.random() * 0.35 + 0.1,
      speedX: (Math.random() - 0.5) * 0.15,
      alpha: Math.random() * 0.8 + 0.2,
    };
  }

  private start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.frame = requestAnimationFrame(this.tick);
  }

  private stop(): void {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  private readonly tick = (): void => {
    const ctx = this.ctx;
    if (!ctx || !this.running) {
      return;
    }

    ctx.clearRect(0, 0, this.width, this.height);
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.y -= p.speedY;
      p.x += p.speedX;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(115, 130, 255, ${p.alpha * (p.y / Math.max(this.height, 1))})`;
      ctx.fill();

      if (p.y <= 10) {
        this.particles[i] = this.createParticle(true);
      }
    }

    this.frame = requestAnimationFrame(this.tick);
  };
}
