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

/** Fullscreen triangle — the whole orb is raymarched in the fragment shader. */
const VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

/**
 * JARVIS-style hologram: a white-blue core, a tangle of filaments wrapped around an
 * irregular energy volume, wisps escaping past the surface, and sparks drifting outward.
 * Filaments are the intersection of two iso-surfaces of domain-warped value noise (baked
 * into a tileable 3D texture so each march step costs three texture fetches).
 *
 * `uLevel` is the smoothed voice level, `uBulge` a slower follower (size), `uFlow` a
 * clock that runs faster while speaking — motion speeds up without ever jumping.
 */
const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uFlow;
uniform float uLevel;
uniform float uBulge;
uniform vec3 uColor;
uniform vec3 uColorIce;
uniform highp sampler3D uNoise;
out vec4 frag;

const int STEPS = 56;

vec3 hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

/** Smooth value noise from the baked texture (8 lattice cells per period). */
vec3 noise3(vec3 p) {
  return texture(uNoise, p * 0.125).rgb;
}

vec3 fbm3(vec3 p) {
  vec3 v = vec3(0.0);
  float a = 0.5;
  for (int i = 0; i < 2; i++) {
    v += a * noise3(p);
    p = p * 2.05 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return v / 0.75;
}

mat2 rot(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

float line(float n, float w) {
  return smoothstep(w, 0.0, abs(n - 0.5));
}

float sparks(vec2 uv, float t, float flow, float lvl) {
  float ang = atan(uv.y, uv.x);
  float rad = length(uv);
  float s = 0.0;
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float na = 22.0 + fk * 10.0;
    float speed = 0.2 + fk * 0.12;
    vec2 cell = vec2((ang / 6.2831853 + 0.5) * na, rad * 30.0 - flow * speed * 2.5 + fk * 3.7);
    vec2 id = floor(cell);
    vec2 f = fract(cell) - 0.5;
    vec3 h = hash3(vec3(id, fk * 7.0 + 1.0));
    float keep = step(0.78 - lvl * 0.22, h.x);
    vec2 d = f - (h.yz - 0.5) * 0.6;
    d.y *= 0.25 + h.z * 0.45;
    float dist = length(d);
    float twinkle = 0.5 + 0.5 * sin(t * (3.0 + h.x * 6.0) + h.y * 20.0);
    float band = smoothstep(0.12 + fk * 0.05, 0.22 + fk * 0.06, rad)
      * (1.0 - smoothstep(0.3 + fk * 0.08, 0.46 + fk * 0.06, rad));
    s += keep * pow(max(0.0, 1.0 - dist * 11.0), 2.5) * twinkle * (0.5 + h.z) * band;
  }
  return s;
}

/** HUD rings: two thin solids, one dashed arc, one tick ring. Widen with the voice. */
float rings(vec2 uv, float t, float flow, float lvl) {
  float ang = atan(uv.y, uv.x);
  float rad = length(uv);
  float s = 0.0;
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float dir = fk * 2.0 - 1.0;
    float spin = sin(ang + dir * (t * 0.18 + flow * 0.04));
    float r0 = 0.13 + fk * 0.075 + lvl * (0.03 + fk * 0.02) + spin * 0.004;
    s += (1.0 - smoothstep(0.0, 0.0045, abs(rad - r0))) * (0.6 - fk * 0.18);
  }
  float uDash = (ang + t * 0.25 + flow * 0.05) / 6.2831853 + 0.5;
  float fr = fract(uDash * 14.0);
  float gap = step(0.16, fr) * step(fr, 0.84);
  s += gap * (1.0 - smoothstep(0.0, 0.005, abs(rad - (0.24 + lvl * 0.055)))) * 0.85;
  float tick = step(0.72, fract((ang - t * 0.12) / 6.2831853 * 60.0));
  s += tick * (1.0 - smoothstep(0.0, 0.006, abs(rad - (0.32 + lvl * 0.05)))) * 0.75;
  return s;
}

float dust(vec2 uv, float t) {
  vec2 p = uv * 26.0 + vec2(t * 0.12, -t * 0.07);
  vec2 id = floor(p);
  vec2 f = fract(p) - 0.5;
  vec3 h = hash3(vec3(id, 41.0));
  vec2 d = f - (h.xy - 0.5) * 0.7;
  float keep = step(0.86, h.z);
  float tw = 0.5 + 0.5 * sin(t * 2.0 + h.x * 30.0);
  return keep * pow(max(0.0, 1.0 - length(d) * 6.0), 2.0) * tw;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float t = uTime;
  float flow = uFlow;
  float lvl = clamp(uLevel, 0.0, 1.0);
  float bulge = clamp(uBulge, 0.0, 1.0);

  vec3 ro = vec3(0.0, 0.0, 2.6);
  vec3 rd = normalize(vec3(uv, -1.25));
  float R = 1.02;
  float b = dot(ro, rd);
  float c = dot(ro, ro) - R * R;
  float h = b * b - c;

  vec3 col = vec3(0.0);
  if (h > 0.0) {
    h = sqrt(h);
    float t0 = -b - h;
    float t1 = -b + h;
    float dt = (t1 - t0) / float(STEPS);
    mat2 mA = rot(t * 0.16 + flow * 0.04);
    mat2 mB = rot(t * 0.09 - flow * 0.03 + 0.7);
    float dither = hash3(vec3(gl_FragCoord.xy, 7.0)).x;
    float tt = t0 + dt * dither;
    float warpAmp = 0.30 + lvl * 0.14;
    for (int i = 0; i < STEPS; i++) {
      vec3 p = ro + rd * tt;
      p.xz *= mA;
      p.yz *= mB;
      vec3 w = noise3(p * 1.5 + vec3(0.0, flow * 0.22, 0.0)) - 0.5;
      vec3 q = p + w * warpAmp;
      float r = length(q);
      tt += dt;
      if (r > 1.0) {
        continue;
      }
      vec3 n = fbm3(q * 3.8 + vec3(flow * 0.11, -flow * 0.08, flow * 0.06));
      float blobR = 0.44 + bulge * 0.08 + (n.z - 0.5) * 0.36;
      float inside = smoothstep(blobR + 0.04, blobR - 0.22, r);
      float shell = exp(-abs(r - blobR) * 10.0);
      float outer = exp(-max(0.0, r - blobR) * (8.0 - lvl * 3.0)) * (1.0 - inside) * smoothstep(0.98, 0.7, r);
      float fa = line(n.x, 0.05);
      float fb = line(n.y, 0.06);
      float fil = pow(fa * fb, 1.6);
      float glow = line(n.x, 0.12) * line(n.y, 0.14);
      float weight = inside * 0.5 + shell * 1.5 + outer * (0.2 + lvl * 1.1);
      float d = (fil * 30.0 + glow * 0.9) * weight;
      d += inside * (0.04 + lvl * 0.05) * (0.4 + n.z);
      float toward = smoothstep(0.42, 0.0, r);
      float dots = step(0.986, hash3(floor(q * 34.0)).x) * shell * (0.55 + lvl * 0.9);
      col += mix(uColor, uColorIce, 0.55 + toward * 0.35 * fil) * d * dt * (0.7 + 0.6 * dither);
      col += uColorIce * dots * dt * 2.4;
    }
  }

  // Nucleus: larger than the filament scale and it breathes with each syllable (uLevel),
  // while the outer halo follows the slower size envelope (uBulge).
  float rr = length(uv);
  float cs = 1.0 + lvl * 0.55 + bulge * 0.15;
  float rc = rr / cs;
  float core = exp(-rc * rc * 230.0);
  float mid = exp(-rc * rc * 72.0);
  float rim = exp(-abs(rc - 0.085) * 95.0);
  float halo = exp(-rr * rr * (22.0 - bulge * 6.0));
  col += vec3(0.96, 0.99, 1.0) * core * (1.5 + lvl * 0.8);
  col += mix(uColor, uColorIce, 0.65) * mid * (0.55 + lvl * 0.5);
  col += mix(uColor, uColorIce, 0.4) * rim * (0.35 + lvl * 0.45);
  col += uColor * halo * (0.4 + lvl * 0.45);

  col += uColorIce * rings(uv, t, flow, lvl) * (0.7 + lvl * 0.9);

  float sp = sparks(uv, t, flow, lvl);
  col += mix(uColorIce, vec3(1.0), 0.25) * sp * (1.8 + lvl * 2.0);
  col += uColor * dust(uv, t) * 0.3 * (1.0 - smoothstep(0.3, 0.5, rr));

  // Hue-preserving tonemap: cyan stays cyan, only the hottest pixels bleach to white.
  float lum = dot(col, vec3(0.3, 0.5, 0.2));
  float mapped = 1.0 - exp(-lum * 1.4);
  col = col * (mapped / max(lum, 1e-4));
  col = mix(col, vec3(1.0), smoothstep(0.9, 2.6, lum));
  col = clamp(col, 0.0, 1.0);
  float alpha = clamp(max(col.r, max(col.g, col.b)) * 1.1, 0.0, 1.0);
  frag = vec4(col, alpha);
}
`;

const COLORS: Record<AuraState, [number, number, number]> = {
  idle: [0.2, 0.38, 0.95],
  listening: [0.26, 0.46, 1.0],
  thinking: [0.22, 0.4, 0.92],
  speaking: [0.3, 0.5, 1.0],
};
const ICE: [number, number, number] = [0.66, 0.85, 1.0];

/** Raymarch cost scales with pixels; the glow is soft enough to upscale from these caps. */
const MAX_RENDER_PX = { stage: 640, panel: 360, compact: 160 };
const NOISE_TEX_SIZE = 64;
const NOISE_CELLS = 8;

/** Voice envelope: fast attack, slower release, plus a slow "size" follower (per second). */
const ATTACK = 22;
const RELEASE = 6;
const BULGE_FOLLOW = 2.2;
const FLOW_IDLE = 0.55;
const FLOW_VOICE = 2.4;

interface Uniforms {
  res: WebGLUniformLocation | null;
  time: WebGLUniformLocation | null;
  flow: WebGLUniformLocation | null;
  level: WebGLUniformLocation | null;
  bulge: WebGLUniformLocation | null;
  color: WebGLUniformLocation | null;
  ice: WebGLUniformLocation | null;
}

@Component({
  selector: 'app-aura-orb',
  standalone: true,
  template: `<canvas #canvas aria-hidden="true"></canvas>`,
  host: {
    '[class.compact]': 'compact()',
    '[class.inline]': 'inline()',
    '[class.stage]': 'stage()',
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
    :host.inline { height: 1.65rem; width: 1.65rem; }
    :host.stage {
      width: min(88vmin, 20rem);
      height: min(88vmin, 20rem);
    }
    canvas { width: min(100%, 16rem); height: 100%; display: block; }
    :host.compact canvas { width: 3.75rem; }
    :host.inline canvas { width: 1.65rem; height: 1.65rem; filter: drop-shadow(0 0 4px rgba(80, 210, 255, 0.4)); }
    :host.stage canvas {
      width: 100%;
      height: 100%;
      filter: drop-shadow(0 0 18px rgba(80, 210, 255, 0.24));
    }
    :host.static canvas { opacity: 0.85; filter: none; }
  `,
})
export class AuraOrbComponent implements AfterViewInit, OnDestroy {
  readonly state = input<AuraState>('idle');
  readonly level = input(0);
  readonly compact = input(false);
  readonly inline = input(false);
  readonly stage = input(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  readonly staticOrb = preferReducedMotion() || isHighContrast();

  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private noiseTex: WebGLTexture | null = null;
  private uniforms: Uniforms | null = null;
  private frame = 0;
  private running = false;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private lastTime = 0;
  private smoothLevel = 0;
  private bulge = 0;
  private flow = 0;
  private onHide = (): void => this.syncLoop();
  private onResize = (): void => this.resize();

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
    window.addEventListener('resize', this.onResize);
    const canvas = this.canvas().nativeElement;
    this.resize();
    if (this.staticOrb) {
      this.ctx2d = canvas.getContext('2d');
      this.drawStatic();
      return;
    }
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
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
    window.removeEventListener('resize', this.onResize);
    const gl = this.gl;
    if (gl) {
      gl.deleteTexture(this.noiseTex);
      gl.deleteVertexArray(this.vao);
      gl.deleteProgram(this.program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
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
    this.lastTime = 0;
    if (this.gl) {
      this.frame = requestAnimationFrame((t) => this.drawGl(t));
    } else if (this.ctx2d) {
      this.frame = requestAnimationFrame((t) => this.draw2d(t));
    }
  }

  private defaultSize(): { w: number; h: number } {
    if (this.stage()) {
      return { w: 560, h: 560 };
    }
    if (this.compact()) {
      return { w: 76, h: 76 };
    }
    return { w: 220, h: 160 };
  }

  private resize(): void {
    const canvas = this.canvas().nativeElement;
    const rect = canvas.getBoundingClientRect();
    const fallback = this.defaultSize();
    const cssW = rect.width || fallback.w;
    const cssH = rect.height || fallback.h;
    const cap = this.stage() ? MAX_RENDER_PX.stage : this.compact() ? MAX_RENDER_PX.compact : MAX_RENDER_PX.panel;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, cap / Math.max(cssW, cssH));
    const width = Math.max(2, Math.floor(cssW * dpr));
    const height = Math.max(2, Math.floor(cssH * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  private initGl(gl: WebGL2RenderingContext): boolean {
    const program = link(gl, VERT, FRAG);
    if (!program) {
      return false;
    }
    this.program = program;
    const vao = gl.createVertexArray();
    if (vao) {
      gl.bindVertexArray(vao);
      this.vao = vao;
    }
    this.noiseTex = createNoiseTexture(gl, NOISE_TEX_SIZE, NOISE_CELLS);
    if (!this.noiseTex) {
      return false;
    }
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D, this.noiseTex);
    gl.uniform1i(gl.getUniformLocation(program, 'uNoise'), 0);
    this.uniforms = {
      res: gl.getUniformLocation(program, 'uRes'),
      time: gl.getUniformLocation(program, 'uTime'),
      flow: gl.getUniformLocation(program, 'uFlow'),
      level: gl.getUniformLocation(program, 'uLevel'),
      bulge: gl.getUniformLocation(program, 'uBulge'),
      color: gl.getUniformLocation(program, 'uColor'),
      ice: gl.getUniformLocation(program, 'uColorIce'),
    };
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    return true;
  }

  /** Attack/release envelope so a raw per-frame analyser level never makes the orb twitch. */
  private advanceEnvelope(seconds: number): void {
    const dt = this.lastTime ? Math.min(0.05, seconds - this.lastTime) : 1 / 60;
    this.lastTime = seconds;
    const target = Math.max(0, Math.min(1, this.level()));
    const rate = target > this.smoothLevel ? ATTACK : RELEASE;
    this.smoothLevel += (target - this.smoothLevel) * (1 - Math.exp(-dt * rate));
    this.bulge += (this.smoothLevel - this.bulge) * (1 - Math.exp(-dt * BULGE_FOLLOW));
    this.flow += dt * (FLOW_IDLE + this.smoothLevel * FLOW_VOICE);
  }

  private drawGl(time: number): void {
    const gl = this.gl;
    const program = this.program;
    const u = this.uniforms;
    if (!gl || !program || !u || !this.running) {
      return;
    }
    const seconds = time * 0.001;
    this.advanceEnvelope(seconds);
    this.resize();
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    if (this.vao) {
      gl.bindVertexArray(this.vao);
    }
    const color = COLORS[this.state()];
    gl.uniform2f(u.res, gl.canvas.width, gl.canvas.height);
    gl.uniform1f(u.time, seconds);
    gl.uniform1f(u.flow, this.flow);
    gl.uniform1f(u.level, this.smoothLevel);
    gl.uniform1f(u.bulge, this.bulge);
    gl.uniform3f(u.color, color[0], color[1], color[2]);
    gl.uniform3f(u.ice, ICE[0], ICE[1], ICE[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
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
    const seconds = time * 0.001;
    this.advanceEnvelope(seconds);
    this.paintEnergy(this.ctx2d, seconds, this.flow, this.smoothLevel);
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
    this.paintEnergy(ctx, 0, 0, 0);
  }

  /** Canvas 2D fallback (no WebGL2 / reduced motion): core, tangled filaments, sparks. */
  private paintEnergy(ctx: CanvasRenderingContext2D, time: number, flow: number, level: number): void {
    const canvas = ctx.canvas;
    const color = COLORS[this.state()];
    const rgb = `${Math.round(color[0] * 255)}, ${Math.round(color[1] * 255)}, ${Math.round(color[2] * 255)}`;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const r = Math.min(canvas.width, canvas.height) * (0.22 + level * 0.05);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';

    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.7);
    halo.addColorStop(0, `rgba(${rgb}, ${0.32 + level * 0.25})`);
    halo.addColorStop(0.5, `rgba(${rgb}, 0.1)`);
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo;
    ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const strands = 16;
    const pts = 22;
    for (let s = 0; s < strands; s += 1) {
      const seed = s * 13.7;
      const bright = 0.35 + hash01(seed + 3) * 0.5;
      ctx.strokeStyle = `rgba(${rgb}, ${bright})`;
      ctx.lineWidth = Math.max(0.8, r * (0.012 + hash01(seed + 5) * 0.014));
      ctx.beginPath();
      for (let i = 0; i <= pts; i += 1) {
        const u = i / pts;
        const a = seed + u * (2.2 + hash01(seed) * 3.1) + flow * (0.25 + hash01(seed + 1) * 0.2);
        const wobble = Math.sin(u * 9.0 + flow * 1.3 + seed) * 0.16 + Math.sin(u * 4.0 - flow * 0.8 + seed * 0.5) * 0.12;
        const radial = 0.55 + hash01(seed + 2) * 0.5 + wobble + level * 0.12;
        const x = Math.cos(a) * r * radial * 1.08;
        const y = Math.sin(a) * r * radial * 0.96;
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }

    ctx.setLineDash([Math.max(4, r * 0.08), Math.max(5, r * 0.1)]);
    ctx.strokeStyle = `rgba(168, 216, 255, ${0.4 + level * 0.35})`;
    ctx.lineWidth = Math.max(1, r * 0.012);
    for (const scale of [1.15, 1.55]) {
      ctx.beginPath();
      ctx.arc(0, 0, r * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    const coreR = r * (0.72 + level * 0.35);
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, coreR);
    core.addColorStop(0, 'rgba(245, 252, 255, 0.95)');
    core.addColorStop(0.3, `rgba(${rgb}, ${0.75 + level * 0.2})`);
    core.addColorStop(1, 'transparent');
    ctx.fillStyle = core;
    ctx.fillRect(-coreR, -coreR, coreR * 2, coreR * 2);

    ctx.fillStyle = `rgba(${rgb}, 0.9)`;
    const sparks = 26 + Math.round(level * 18);
    for (let i = 0; i < sparks; i += 1) {
      const a = hash01(i * 17 + Math.floor(flow * 1.5)) * Math.PI * 2;
      const d = r * (0.8 + hash01(i * 9 + Math.floor(flow)) * 1.1);
      const size = 0.6 + hash01(i) * 1.5;
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 3 + i);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function hash01(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Tileable smooth value noise (RGB = three independent channels) baked into a 3D texture.
 * `cells` lattice points per axis, smoothstep-interpolated; REPEAT wrap keeps it seamless.
 */
function createNoiseTexture(gl: WebGL2RenderingContext, size: number, cells: number): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) {
    return null;
  }
  let seed = 0x9e3779b9;
  const rnd = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const lattice = new Float32Array(cells * cells * cells * 3);
  for (let i = 0; i < lattice.length; i += 1) {
    lattice[i] = rnd();
  }
  const lat = (x: number, y: number, z: number, c: number): number =>
    lattice[(((z % cells) * cells + (y % cells)) * cells + (x % cells)) * 3 + c];
  const per = size / cells;
  const fade = (t: number): number => t * t * (3 - 2 * t);
  const data = new Uint8Array(size * size * size * 4);
  let o = 0;
  for (let z = 0; z < size; z += 1) {
    const gz = z / per;
    const iz = Math.floor(gz);
    const tz = fade(gz - iz);
    for (let y = 0; y < size; y += 1) {
      const gy = y / per;
      const iy = Math.floor(gy);
      const ty = fade(gy - iy);
      for (let x = 0; x < size; x += 1) {
        const gx = x / per;
        const ix = Math.floor(gx);
        const tx = fade(gx - ix);
        for (let c = 0; c < 3; c += 1) {
          const c00 = lat(ix, iy, iz, c) + (lat(ix + 1, iy, iz, c) - lat(ix, iy, iz, c)) * tx;
          const c10 = lat(ix, iy + 1, iz, c) + (lat(ix + 1, iy + 1, iz, c) - lat(ix, iy + 1, iz, c)) * tx;
          const c01 = lat(ix, iy, iz + 1, c) + (lat(ix + 1, iy, iz + 1, c) - lat(ix, iy, iz + 1, c)) * tx;
          const c11 = lat(ix, iy + 1, iz + 1, c) + (lat(ix + 1, iy + 1, iz + 1, c) - lat(ix, iy + 1, iz + 1, c)) * tx;
          const c0 = c00 + (c10 - c00) * ty;
          const c1 = c01 + (c11 - c01) * ty;
          data[o + c] = Math.round((c0 + (c1 - c0) * tz) * 255);
        }
        data[o + 3] = 255;
        o += 4;
      }
    }
  }
  gl.bindTexture(gl.TEXTURE_3D, tex);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, size, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT);
  return tex;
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
