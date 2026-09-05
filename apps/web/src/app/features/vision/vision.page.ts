import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Detection, OrtBackend } from './yolo-core';
import { YoloSession } from './yolo-session';
import type { WorkerInMessage, WorkerOutMessage } from './yolo.worker';

type ConcurrencyMode = 'worker' | 'main';

@Component({
  selector: 'app-vision-page',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './vision.page.html',
  styleUrl: './vision.page.scss',
})
export class VisionPage implements AfterViewInit, OnDestroy {
  @ViewChild('videoEl', { static: true }) videoRef!: ElementRef<HTMLVideoElement>;
  @ViewChild('canvasEl', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('fpsSpark', { static: false }) fpsSparkRef?: ElementRef<HTMLCanvasElement>;

  readonly mode = signal<ConcurrencyMode>('worker');
  readonly running = signal(false);
  readonly busy = signal(false);
  readonly backend = signal<OrtBackend | 'starting' | 'idle'>('idle');
  readonly fps = signal(0);
  readonly inferMs = signal(0);
  readonly dropped = signal(0);
  readonly detections = signal(0);
  readonly status = signal('Idle — camera frames never leave this device.');
  readonly error = signal<string | null>(null);

  private worker: Worker | null = null;
  private mainSession: YoloSession | null = null;
  private raf = 0;
  private requestId = 0;
  private stream: MediaStream | null = null;
  private boxes: Detection[] = [];
  private frames = 0;
  private fpsWindowStart = 0;
  private destroyed = false;
  private readonly fpsHistory: number[] = [];
  private readonly fpsHistoryMax = 60;

  ngAfterViewInit(): void {
    // warm layout
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    void this.stop();
  }

  async start(): Promise<void> {
    this.error.set(null);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const video = this.videoRef.nativeElement;
      video.srcObject = this.stream;
      await video.play();

      await this.prepareEngine();
      this.running.set(true);
      this.fpsWindowStart = performance.now();
      this.frames = 0;
      this.fpsHistory.length = 0;
      this.dropped.set(0);
      this.loop();
      this.status.set('Running on-device. Frames stay in the browser.');
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : String(err));
      await this.stop();
    }
  }

  async stop(): Promise<void> {
    cancelAnimationFrame(this.raf);
    this.running.set(false);
    this.busy.set(false);
    this.boxes = [];
    this.detections.set(0);
    this.backend.set('idle');

    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    const video = this.videoRef?.nativeElement;
    if (video) {
      video.srcObject = null;
    }

    this.worker?.terminate();
    this.worker = null;
    this.mainSession = null;
    this.status.set('Stopped.');
  }

  async onModeChange(mode: ConcurrencyMode): Promise<void> {
    this.mode.set(mode);
    if (!this.running()) {
      return;
    }
    this.busy.set(false);
    await this.prepareEngine();
  }

  private async prepareEngine(): Promise<void> {
    this.backend.set('starting');
    this.worker?.terminate();
    this.worker = null;
    this.mainSession = null;

    const modelUrl = '/models/yolov8n.onnx';
    if (this.mode() === 'worker') {
      this.worker = new Worker(new URL('./yolo.worker', import.meta.url), { type: 'module' });
      await new Promise<void>((resolve, reject) => {
        if (!this.worker) {
          reject(new Error('Worker failed to start'));
          return;
        }
        this.worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
          const msg = event.data;
          if (msg.type === 'ready') {
            this.backend.set(msg.backend);
            resolve();
          } else if (msg.type === 'error') {
            reject(new Error(msg.message));
          } else if (msg.type === 'result') {
            this.onInferResult(msg.boxes, msg.ms, msg.backend);
          }
        };
        this.worker.onerror = (e) => reject(e.error ?? new Error('Worker error'));
        const init: WorkerInMessage = {
          type: 'init',
          modelUrl,
          preferWebGpu: true,
        };
        this.worker.postMessage(init);
      });
    } else {
      this.mainSession = new YoloSession();
      const backend = await this.mainSession.init(modelUrl, true);
      this.backend.set(backend);
    }
  }

  private loop = (): void => {
    if (this.destroyed || !this.running()) {
      return;
    }
    this.raf = requestAnimationFrame(this.loop);

    const video = this.videoRef.nativeElement;
    const canvas = this.canvasRef.nativeElement;
    if (video.readyState < 2) {
      return;
    }

    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) {
      return;
    }
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(video, 0, 0, w, h);
    this.drawBoxes(ctx);

    this.frames += 1;
    const elapsed = performance.now() - this.fpsWindowStart;
    if (elapsed >= 1000) {
      const nextFps = Math.round((this.frames * 1000) / elapsed);
      this.fps.set(nextFps);
      this.pushFpsSample(nextFps);
      this.frames = 0;
      this.fpsWindowStart = performance.now();
    }

    void this.maybeInfer(canvas);
  };

  private pushFpsSample(value: number): void {
    this.fpsHistory.push(value);
    if (this.fpsHistory.length > this.fpsHistoryMax) {
      this.fpsHistory.shift();
    }
    this.drawFpsSparkline();
  }

  private drawFpsSparkline(): void {
    const canvas = this.fpsSparkRef?.nativeElement;
    if (!canvas) {
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 160;
    const cssH = canvas.clientHeight || 40;
    const w = Math.max(1, Math.floor(cssW * dpr));
    const h = Math.max(1, Math.floor(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.clearRect(0, 0, w, h);
    const samples = this.fpsHistory;
    if (samples.length < 2) {
      return;
    }
    const max = Math.max(60, ...samples);
    ctx.strokeStyle = '#1f6b5c';
    ctx.lineWidth = 1.5 * dpr;
    ctx.beginPath();
    samples.forEach((v, i) => {
      const x = (i / (samples.length - 1)) * (w - 2 * dpr) + dpr;
      const y = h - (v / max) * (h - 4 * dpr) - 2 * dpr;
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();
  }

  private async maybeInfer(canvas: HTMLCanvasElement): Promise<void> {
    if (this.busy()) {
      this.dropped.update((n) => n + 1);
      return;
    }

    this.busy.set(true);
    try {
      if (this.mode() === 'worker' && this.worker) {
        const bitmap = await createImageBitmap(canvas);
        const requestId = ++this.requestId;
        const msg: WorkerInMessage = { type: 'infer', requestId, bitmap };
        this.worker.postMessage(msg, [bitmap]);
        // busy cleared when result arrives
        return;
      }

      if (this.mainSession) {
        const ctx = canvas.getContext('2d')!;
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        // Intentional main-thread jank for demo contrast
        const { boxes, ms } = await this.mainSession.inferImageData(image);
        this.onInferResult(boxes, ms, this.mainSession.backend);
      }
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : String(err));
      this.busy.set(false);
    }
  }

  private onInferResult(boxes: Detection[], ms: number, backend: OrtBackend): void {
    this.boxes = boxes;
    this.detections.set(boxes.length);
    this.inferMs.set(Math.round(ms));
    this.backend.set(backend);
    this.busy.set(false);
  }

  private drawBoxes(ctx: CanvasRenderingContext2D): void {
    for (const box of this.boxes) {
      const x = box.x1;
      const y = box.y1;
      const w = box.x2 - box.x1;
      const h = box.y2 - box.y1;
      ctx.strokeStyle = '#1f6b5c';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      const label = `${box.label} ${(box.score * 100).toFixed(0)}%`;
      ctx.font = '600 12px Sora, sans-serif';
      const tw = ctx.measureText(label).width + 8;
      ctx.fillStyle = 'rgba(21, 32, 43, 0.85)';
      ctx.fillRect(x, Math.max(0, y - 18), tw, 18);
      ctx.fillStyle = '#f7f4ef';
      ctx.fillText(label, x + 4, Math.max(12, y - 5));
    }
  }
}
