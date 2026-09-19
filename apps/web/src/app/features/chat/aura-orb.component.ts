import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  input,
  viewChild,
} from '@angular/core';

import { isHighContrast, preferReducedMotion } from '../../shared/motion';

export type AuraState = 'idle' | 'listening' | 'thinking' | 'speaking';

const POINT_VERT = `#version 300 es
in vec3 aPos;
uniform float uTime;
uniform float uLevel;
uniform float uPoint;
void main() {
  float breathe = 0.06 * sin(uTime * 1.4 + aPos.y * 5.0);
  float noise = 0.05 * sin(aPos.x * 7.0 + uTime * 2.1) * sin(aPos.z * 6.0 - uTime);
  vec3 p = aPos * (1.0 + breathe + uLevel * 0.22 + noise * (0.35 + uLevel));
  float c = cos(uTime * 0.35);
  float s = sin(uTime * 0.35);
  p = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
  gl_Position = vec4(p.xy / (2.15 - p.z), 0.0, 1.0);
  gl_PointSize = uPoint * (1.6 + uLevel * 2.4) * (1.0 + p.z * 0.35);
}
`;

const POINT_FRAG = `#version 300 es
precision mediump float;
uniform vec3 uColor;
uniform float uAlpha;
out vec4 frag;
void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float r = dot(uv, uv);
  if (r > 1.0) discard;
  float rim = smoothstep(0.2, 0.95, r);
  float core = smoothstep(1.0, 0.0, r);
  frag = vec4(uColor, uAlpha * core * (0.35 + rim));
}
`;

const COLORS: Record<AuraState, [number, number, number]> = {
  idle: [0.45, 0.78, 0.72],
  listening: [0.95, 0.62, 0.28],
  thinking: [0.45, 0.62, 0.98],
  speaking: [0.78, 0.9, 0.42],
};

@Component({
  selector: 'app-aura-orb',
  standalone: true,
  template: `<canvas #canvas aria-hidden="true"></canvas>`,
  host: {
    '[class.compact]': 'compact()',
    '[class.static]': 'staticOrb',
  },
  styles: `
    :host {
      display: grid;
      place-items: center;
      height: 11rem;
      pointer-events: none;
    }
    :host.compact { height: 3.75rem; }
    canvas { width: min(100%, 16rem); height: 100%; display: block; }
    :host.compact canvas { width: 3.75rem; }
    :host.static canvas { opacity: 0.85; }
  `,
})
export class AuraOrbComponent implements AfterViewInit, OnDestroy {
  readonly state = input<AuraState>('idle');
  readonly level = input(0);
  readonly compact = input(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  readonly staticOrb = preferReducedMotion() || isHighContrast();

  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private pointCount = 0;
  private frame = 0;
  private running = false;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private onHide = (): void => this.syncLoop();

  constructor() {
    effect(() => {
      this.state();
      this.level();
      if (this.staticOrb && this.ctx2d) {
        this.drawStatic();
      }
    });
  }

  ngAfterViewInit(): void {
    document.addEventListener('visibilitychange', this.onHide);
    const canvas = this.canvas().nativeElement;
    this.resize();
    if (this.staticOrb) {
      this.ctx2d = canvas.getContext('2d');
      this.drawStatic();
      return;
    }
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: false });
    if (!gl || !this.initGl(gl)) {
      this.ctx2d = canvas.getContext('2d');
      this.start2d();
      return;
    }
    this.gl = gl;
    this.running = true;
    this.frame = requestAnimationFrame((t) => this.drawGl(t));
  }

  ngOnDestroy(): void {
    this.running = false;
    cancelAnimationFrame(this.frame);
    document.removeEventListener('visibilitychange', this.onHide);
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private syncLoop(): void {
    if (document.hidden) {
      this.running = false;
      cancelAnimationFrame(this.frame);
      return;
    }
    if (this.staticOrb || this.running) {
      return;
    }
    this.running = true;
    if (this.gl) {
      this.frame = requestAnimationFrame((t) => this.drawGl(t));
    } else if (this.ctx2d) {
      this.frame = requestAnimationFrame((t) => this.draw2d(t));
    }
  }

  private resize(): void {
    const canvas = this.canvas().nativeElement;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(2, Math.floor((rect.width || (this.compact() ? 76 : 220)) * dpr));
    const height = Math.max(2, Math.floor((rect.height || (this.compact() ? 76 : 160)) * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  private initGl(gl: WebGL2RenderingContext): boolean {
    const program = link(gl, POINT_VERT, POINT_FRAG);
    if (!program) {
      return false;
    }
    const positions = fibonacci(this.compact() ? 180 : 320);
    const buffer = gl.createBuffer();
    if (!buffer) {
      return false;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
    this.program = program;
    this.buffer = buffer;
    this.pointCount = positions.length / 3;
    return true;
  }

  private drawGl(time: number): void {
    const gl = this.gl;
    const program = this.program;
    if (!gl || !program || !this.running) {
      return;
    }
    this.resize();
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const pos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 0, 0);
    gl.uniform1f(gl.getUniformLocation(program, 'uTime'), time * 0.001);
    gl.uniform1f(gl.getUniformLocation(program, 'uLevel'), Math.max(0, Math.min(1, this.level())));
    const color = COLORS[this.state()];
    const point = gl.getUniformLocation(program, 'uPoint');
    const rgb = gl.getUniformLocation(program, 'uColor');
    const alpha = gl.getUniformLocation(program, 'uAlpha');
    gl.uniform3f(rgb, color[0], color[1], color[2]);
    gl.uniform1f(point, this.compact() ? 5.5 : 7.5);
    gl.uniform1f(alpha, 0.22);
    gl.drawArrays(gl.POINTS, 0, this.pointCount);
    gl.uniform1f(point, this.compact() ? 2.2 : 2.8);
    gl.uniform1f(alpha, 0.9);
    gl.drawArrays(gl.POINTS, 0, this.pointCount);
    this.frame = requestAnimationFrame((t) => this.drawGl(t));
  }

  private start2d(): void {
    if (!this.ctx2d) {
      return;
    }
    this.running = true;
    this.frame = requestAnimationFrame((t) => this.draw2d(t));
  }

  private draw2d(time: number): void {
    if (!this.ctx2d || !this.running) {
      return;
    }
    this.paintCircle(this.ctx2d, 0.08 * Math.sin(time * 0.004) + this.level() * 0.12);
    this.frame = requestAnimationFrame((t) => this.draw2d(t));
  }

  private drawStatic(): void {
    const canvas = this.canvas().nativeElement;
    const ctx = this.ctx2d ?? canvas.getContext('2d');
    this.ctx2d = ctx;
    if (!ctx) {
      return;
    }
    this.resize();
    this.paintCircle(ctx, 0);
  }

  private paintCircle(ctx: CanvasRenderingContext2D, extra: number): void {
    const canvas = ctx.canvas;
    const color = COLORS[this.state()];
    const css = `rgb(${Math.round(color[0] * 255)}, ${Math.round(color[1] * 255)}, ${Math.round(color[2] * 255)})`;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const radius = Math.min(canvas.width, canvas.height) * (0.28 + extra);
    const gradient = ctx.createRadialGradient(
      canvas.width / 2,
      canvas.height / 2,
      radius * 0.2,
      canvas.width / 2,
      canvas.height / 2,
      radius,
    );
    gradient.addColorStop(0, css);
    gradient.addColorStop(1, 'transparent');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function fibonacci(count: number): Float32Array {
  const out = new Float32Array(count * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const ring = Math.sqrt(1 - y * y);
    const theta = golden * i;
    out[i * 3] = Math.cos(theta) * ring;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = Math.sin(theta) * ring;
  }
  return out;
}

function link(gl: WebGL2RenderingContext, vertSrc: string, fragSrc: string): WebGLProgram | null {
  const program = gl.createProgram();
  const vert = compile(gl, gl.VERTEX_SHADER, vertSrc);
  const frag = compile(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!program || !vert || !frag) {
    return null;
  }
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  gl.deleteShader(vert);
  gl.deleteShader(frag);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) {
    return null;
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}
