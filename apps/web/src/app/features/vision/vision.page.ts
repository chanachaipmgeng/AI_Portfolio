import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { VISION_ICONS } from '../../shared/icons';
import {
  clearFaceGallery,
  deleteFaceGalleryEntry,
  FaceGalleryEntry,
  listFaceGallery,
  upsertFaceGalleryEntry,
} from './face-gallery';
import {
  detectFaces,
  ensureFaceModels,
  FaceMatch,
  matchDescriptor,
} from './face-session';
import { Detection, OrtBackend, POSE_EDGES, PoseDetection } from './yolo-core';
import { YoloSession, YoloTask } from './yolo-session';
import type { WorkerInMessage, WorkerOutMessage } from './yolo.worker';

type ConcurrencyMode = 'worker' | 'main';
type OverlayMode = 'detect' | 'pose' | 'both' | 'face';

const HEADER_INTS = 2;

@Component({
  selector: 'app-vision-page',
  standalone: true,
  imports: [FormsModule, TranslatePipe, ...VISION_ICONS],
  templateUrl: './vision.page.html',
  styleUrl: './vision.page.scss',
})
export class VisionPage implements AfterViewInit, OnDestroy {
  @ViewChild('videoEl', { static: true }) videoRef!: ElementRef<HTMLVideoElement>;
  @ViewChild('canvasEl', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('fpsSpark', { static: false }) fpsSparkRef?: ElementRef<HTMLCanvasElement>;

  readonly locale = inject(LocaleService);
  readonly mode = signal<ConcurrencyMode>('worker');
  readonly overlay = signal<OverlayMode>('pose');
  readonly running = signal(false);
  readonly busy = signal(false);
  readonly backend = signal<OrtBackend | 'face-api' | 'starting' | 'idle'>('idle');
  readonly fps = signal(0);
  readonly inferMs = signal(0);
  readonly dropped = signal(0);
  readonly detections = signal(0);
  readonly isolated = signal(
    typeof crossOriginIsolated !== 'undefined' ? crossOriginIsolated : false,
  );
  readonly sabPath = signal(false);
  readonly status = signal('');
  readonly error = signal<string | null>(null);
  readonly enrollName = signal('');
  readonly gallery = signal<FaceGalleryEntry[]>([]);
  readonly faceBusy = signal(false);

  private worker: Worker | null = null;
  private mainSession: YoloSession | null = null;
  private raf = 0;
  private requestId = 0;
  private stream: MediaStream | null = null;
  private boxes: Detection[] = [];
  private poses: PoseDetection[] = [];
  private faces: FaceMatch[] = [];
  private frames = 0;
  private fpsWindowStart = 0;
  private destroyed = false;
  private readonly fpsHistory: number[] = [];
  private readonly fpsHistoryMax = 60;
  private sab: SharedArrayBuffer | null = null;
  private sabWidth = 0;
  private sabHeight = 0;
  private sabFrameId = 0;

  ngAfterViewInit(): void {
    this.isolated.set(!!crossOriginIsolated);
    this.status.set(this.locale.t('vision.statusReady'));
    void this.refreshGallery();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    void this.stop();
  }

  async start(): Promise<void> {
    this.error.set(null);
    try {
      const facing = this.overlay() === 'face' ? 'user' : 'environment';
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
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
      this.status.set(
        this.locale.t('vision.statusRunning', {
          mode: this.overlay() === 'face' ? 'face' : this.sabPath() ? 'SAB' : this.mode(),
        }),
      );
    } catch (err) {
      this.error.set(
        err instanceof Error ? err.message : this.locale.t('vision.statusCameraDenied'),
      );
      await this.stop();
    }
  }

  async stop(): Promise<void> {
    cancelAnimationFrame(this.raf);
    this.running.set(false);
    this.busy.set(false);
    this.boxes = [];
    this.poses = [];
    this.faces = [];
    this.detections.set(0);
    this.backend.set('idle');
    this.sabPath.set(false);
    this.sab = null;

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
    this.status.set(this.locale.t('vision.statusStopped'));
  }

  async onModeChange(mode: ConcurrencyMode): Promise<void> {
    this.mode.set(mode);
    if (!this.running() || this.overlay() === 'face') {
      return;
    }
    this.busy.set(false);
    await this.prepareEngine();
  }

  async onOverlayChange(overlay: OverlayMode): Promise<void> {
    this.overlay.set(overlay);
    if (!this.running()) {
      return;
    }
    this.busy.set(false);
    await this.prepareEngine();
  }

  async enrollCurrentFace(): Promise<void> {
    const name = this.enrollName().trim();
    if (!name || !this.running() || this.overlay() !== 'face') {
      return;
    }
    this.faceBusy.set(true);
    this.error.set(null);
    try {
      const faces = await detectFaces(this.videoRef.nativeElement);
      if (!faces.length) {
        this.error.set(this.locale.t('vision.faceNoFace'));
        return;
      }
      faces.sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);
      await upsertFaceGalleryEntry(name, Array.from(faces[0]!.descriptor));
      this.enrollName.set('');
      await this.refreshGallery();
      this.status.set(this.locale.t('vision.faceEnrolled', { name }));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : String(err));
    } finally {
      this.faceBusy.set(false);
    }
  }

  async removeGalleryEntry(id: string): Promise<void> {
    await deleteFaceGalleryEntry(id);
    await this.refreshGallery();
  }

  async clearGallery(): Promise<void> {
    await clearFaceGallery();
    await this.refreshGallery();
  }

  private async refreshGallery(): Promise<void> {
    this.gallery.set(await listFaceGallery());
  }

  private taskForOverlay(): YoloTask {
    return this.overlay() === 'detect' ? 'detect' : 'pose';
  }

  private modelUrlForTask(task: YoloTask): string {
    return task === 'pose' ? '/models/yolov8n-pose.onnx' : '/models/yolov8n.onnx';
  }

  private async prepareEngine(): Promise<void> {
    this.backend.set('starting');
    this.worker?.terminate();
    this.worker = null;
    this.mainSession = null;
    this.sab = null;
    this.sabPath.set(false);
    this.boxes = [];
    this.poses = [];
    this.faces = [];

    if (this.overlay() === 'face') {
      await ensureFaceModels();
      this.backend.set('face-api');
      return;
    }

    const task = this.taskForOverlay();
    const modelUrl = this.modelUrlForTask(task);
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
            this.sabPath.set(!!msg.sab && !!crossOriginIsolated);
            resolve();
          } else if (msg.type === 'error') {
            reject(new Error(msg.message));
          } else if (msg.type === 'result') {
            this.onInferResult(msg.boxes, msg.poses, msg.ms, msg.backend);
          }
        };
        this.worker.onerror = (e) => reject(e.error ?? new Error('Worker error'));
        const init: WorkerInMessage = {
          type: 'init',
          modelUrl,
          preferWebGpu: true,
          task,
        };
        this.worker.postMessage(init);
      });
    } else {
      this.mainSession = new YoloSession();
      const backend = await this.mainSession.init(modelUrl, true, task);
      this.backend.set(backend);
      this.sabPath.set(false);
    }
  }

  private ensureSab(width: number, height: number): SharedArrayBuffer | null {
    if (!crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
      return null;
    }
    const bytes = HEADER_INTS * 4 + width * height * 4;
    if (!this.sab || this.sabWidth !== width || this.sabHeight !== height) {
      try {
        this.sab = new SharedArrayBuffer(bytes);
        this.sabWidth = width;
        this.sabHeight = height;
      } catch {
        this.sab = null;
        return null;
      }
    }
    return this.sab;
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
    this.drawOverlay(ctx);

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
      if (this.overlay() === 'face') {
        const started = performance.now();
        const faces = await detectFaces(this.videoRef.nativeElement);
        const gallery = this.gallery();
        for (const face of faces) {
          const hit = matchDescriptor(face.descriptor, gallery);
          if (hit) {
            face.label = hit.name;
            face.score = hit.score;
          } else {
            face.label = this.locale.t('vision.faceUnknown');
          }
        }
        this.faces = faces;
        this.detections.set(faces.length);
        this.inferMs.set(Math.round(performance.now() - started));
        this.backend.set('face-api');
        this.busy.set(false);
        return;
      }

      if (this.mode() === 'worker' && this.worker) {
        const requestId = ++this.requestId;
        const sab = this.sabPath() ? this.ensureSab(canvas.width, canvas.height) : null;
        if (sab) {
          const ctx = canvas.getContext('2d')!;
          const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const ints = new Int32Array(sab);
          const pixels = new Uint8ClampedArray(sab, HEADER_INTS * 4);
          pixels.set(image.data);
          this.sabFrameId += 1;
          Atomics.store(ints, 1, this.sabFrameId);
          Atomics.store(ints, 0, 1);
          Atomics.notify(ints, 0);
          const msg: WorkerInMessage = {
            type: 'inferSab',
            requestId,
            width: canvas.width,
            height: canvas.height,
            frameId: this.sabFrameId,
            buffer: sab,
          };
          this.worker.postMessage(msg);
          return;
        }

        const bitmap = await createImageBitmap(canvas);
        const msg: WorkerInMessage = { type: 'infer', requestId, bitmap };
        this.worker.postMessage(msg, [bitmap]);
        return;
      }

      if (this.mainSession) {
        const ctx = canvas.getContext('2d')!;
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const { boxes, poses, ms } = await this.mainSession.inferImageData(image);
        this.onInferResult(boxes, poses, ms, this.mainSession.backend);
      }
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : String(err));
      this.busy.set(false);
    }
  }

  private onInferResult(
    boxes: Detection[],
    poses: PoseDetection[],
    ms: number,
    backend: OrtBackend,
  ): void {
    this.boxes = boxes;
    this.poses = poses;
    this.detections.set(this.overlay() === 'pose' ? poses.length : boxes.length);
    this.inferMs.set(Math.round(ms));
    this.backend.set(backend);
    this.busy.set(false);
  }

  private drawOverlay(ctx: CanvasRenderingContext2D): void {
    const mode = this.overlay();
    if (mode === 'face') {
      this.drawFaces(ctx);
      return;
    }
    if (mode === 'detect' || mode === 'both') {
      this.drawBoxes(ctx);
    }
    if (mode === 'pose' || mode === 'both') {
      this.drawPoses(ctx);
    }
  }

  private drawFaces(ctx: CanvasRenderingContext2D): void {
    for (const face of this.faces) {
      const { x, y, width, height } = face.box;
      ctx.strokeStyle = '#1f6b5c';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, width, height);
      const pct = (face.score * 100).toFixed(0);
      const label = `${face.label} ${pct}%`;
      ctx.font = '600 12px Sora, sans-serif';
      const tw = ctx.measureText(label).width + 8;
      ctx.fillStyle = 'rgba(21, 32, 43, 0.85)';
      ctx.fillRect(x, Math.max(0, y - 18), tw, 18);
      ctx.fillStyle = '#f7f4ef';
      ctx.fillText(label, x + 4, Math.max(12, y - 5));
    }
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

  private drawPoses(ctx: CanvasRenderingContext2D): void {
    for (const pose of this.poses) {
      ctx.strokeStyle = 'rgba(179, 92, 42, 0.9)';
      ctx.lineWidth = 2;
      for (const [a, b] of POSE_EDGES) {
        const ka = pose.keypoints[a];
        const kb = pose.keypoints[b];
        if (!ka?.score || !kb?.score) {
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(ka.x, ka.y);
        ctx.lineTo(kb.x, kb.y);
        ctx.stroke();
      }
      for (const k of pose.keypoints) {
        if (!k.score) {
          continue;
        }
        ctx.fillStyle = '#1f6b5c';
        ctx.beginPath();
        ctx.arc(k.x, k.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
