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
import { ActivatedRoute, RouterLink } from '@angular/router';

import { GestureBridgeService } from '../../core/gesture-bridge.service';
import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';
import { VISION_ICONS } from '../../shared/icons';
import { preferReducedMotion } from '../../shared/motion';
import { VISION_CONFIG } from './vision.config';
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
import {
  applyHandGesture,
  bridgeKindFromLabels,
  defaultHandTransform,
  HAND_CONNECTIONS,
  HandGestureKind,
  HandLandmark,
  HandPreviewTransform,
  type GestureLabel,
} from './hands-gestures';
import { GestureRecognizerSession } from './gesture-recognizer-session';
import { HandsSession } from './hands-session';
import { Detection, OrtBackend, POSE_EDGES, PoseDetection, inferStride, nextInputSize } from './yolo-core';
import { VisionModelEntry, loadManifest, loadModelBytes } from './model-cache';
import { GpuFallback, InferTune, YoloSession, YoloTask } from './yolo-session';
import { clampScore, percentile } from './vision-metrics';
import type { WorkerInMessage, WorkerModel, WorkerOutMessage } from './yolo.worker';

const GESTURE_BRIDGE_KINDS = new Set<GestureLabel>([
  'pinch',
  'palm',
  'drag',
  'open_palm',
  'closed_fist',
  'victory',
  'thumb_up',
  'thumb_down',
]);

import { AudioSfxService } from '../../core/audio-sfx.service';

type ConcurrencyMode = 'worker' | 'main';
type OverlayMode = 'detect' | 'pose' | 'both' | 'face' | 'hands';

const HEADER_INTS = 2;

/** Map a getUserMedia failure to a `vision.*` copy key instead of a raw DOMException string. */
export function cameraErrorKey(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'vision.camDenied';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'vision.camNotFound';
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'vision.camBusy';
    case 'SecurityError':
      return 'vision.camInsecure';
    default:
      return 'vision.camGeneric';
  }
}

@Component({
  selector: 'app-vision-page',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe, ...VISION_ICONS],
  templateUrl: './vision.page.html',
  styleUrl: './vision.page.scss',
})
export class VisionPage implements AfterViewInit, OnDestroy {
  @ViewChild('videoEl', { static: true }) videoRef!: ElementRef<HTMLVideoElement>;
  @ViewChild('canvasEl', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('fpsSpark', { static: false }) fpsSparkRef?: ElementRef<HTMLCanvasElement>;

  readonly locale = inject(LocaleService);
  private readonly gestureBridge = inject(GestureBridgeService);
  private readonly sfx = inject(AudioSfxService);
  readonly config = VISION_CONFIG;
  private readonly route = inject(ActivatedRoute);
  readonly mode = signal<ConcurrencyMode>('worker');
  readonly overlay = signal<OverlayMode>('detect');
  readonly running = signal(false);
  readonly busy = signal(false);
  readonly backend = signal<OrtBackend | 'face-api' | 'mediapipe' | 'starting' | 'idle'>('idle');
  /** WebGPU outcome for the current YOLO engine; `null` for face / hands / idle. */
  readonly gpuFallback = signal<GpuFallback | null>(null);
  readonly fps = signal(0);
  readonly inferMs = signal(0);
  readonly inferP50 = signal(0);
  readonly inferP95 = signal(0);
  readonly dropped = signal(0);
  readonly detections = signal(0);
  readonly scoreThreshold = signal<number>(VISION_CONFIG.scoreThreshold);
  readonly iouThreshold = signal<number>(VISION_CONFIG.iouThreshold);
  readonly inputSize = signal<number>(VISION_CONFIG.inputSize);
  readonly loadProgress = signal<number | null>(null);
  readonly loadCached = signal(false);
  readonly detectModels = signal<VisionModelEntry[]>([]);
  readonly modelId = signal('yolov8n');
  readonly isolated = signal(
    typeof crossOriginIsolated !== 'undefined' ? crossOriginIsolated : false,
  );
  readonly sabPath = signal(false);
  readonly status = signal('');
  /** Hide the idle “ready” line — privacy copy lives on the empty canvas. */
  readonly statusVisible = signal(false);
  private readonly detailsQuery: MediaQueryList | undefined =
    typeof matchMedia === 'undefined' ? undefined : matchMedia('(min-width: 960px)');
  /** Desktop rail stays open. Narrow viewports stay a disclosure until Start or a tap. */
  readonly detailsOpen = signal(this.detailsQuery?.matches ?? false);
  private readonly onDetailsQuery = (): void => {
    if (this.detailsQuery?.matches) {
      this.detailsOpen.set(true);
    }
  };
  readonly error = signal<string | null>(null);
  readonly enrollName = signal('');
  readonly gallery = signal<FaceGalleryEntry[]>([]);
  readonly faceBusy = signal(false);
  readonly handGesture = signal<HandGestureKind>('idle');
  readonly handTransform = signal<HandPreviewTransform>(defaultHandTransform());

  private worker: Worker | null = null;
  private readonly mainSessions = new Map<YoloTask, YoloSession>();
  private handsSession: HandsSession | GestureRecognizerSession | null = null;
  private lastBridgeKind: GestureLabel | null = null;
  /** “Both” alternates detect / pose per inference. */
  private nextTask: YoloTask = 'detect';
  private lastFaceAt = 0;
  private lastHandsAt = 0;
  private handLandmarks: HandLandmark[] = [];
  private handWasPinching = false;
  private handLastPinchDist: number | null = null;
  private handLastPalm: HandLandmark | null = null;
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
  private lowStreak = 0;
  private highStreak = 0;
  private frameTick = 0;
  private videoObjectUrl: string | null = null;
  private readonly inferSamples: number[] = [];
  private manifest: VisionModelEntry[] = [];

  ngAfterViewInit(): void {
    this.isolated.set(!!crossOriginIsolated);
    this.scoreThreshold.set(clampScore(this.route.snapshot.queryParamMap.get('score')));
    this.status.set(this.locale.t('vision.statusReady'));
    this.detailsQuery?.addEventListener('change', this.onDetailsQuery);
    void this.refreshGallery();
    void this.loadModelChoices();
  }

  ngOnDestroy(): void {
    this.detailsQuery?.removeEventListener('change', this.onDetailsQuery);
    this.destroyed = true;
    void this.stop();
  }

  onDetailsToggle(event: Event): void {
    const open = (event.target as HTMLDetailsElement).open;
    if (this.detailsQuery?.matches) {
      this.detailsOpen.set(true);
      return;
    }
    this.detailsOpen.set(open);
  }

  async start(videoUrl?: string): Promise<void> {
    this.error.set(null);
    this.revokeVideo();
    try {
      const video = this.videoRef.nativeElement;
      if (videoUrl) {
        this.videoObjectUrl = videoUrl;
        video.srcObject = null;
        video.src = videoUrl;
        video.loop = true;
        await video.play();
      } else {
        const facing = this.isUserFacingOverlay() ? 'user' : 'environment';
        try {
          this.stream = await Promise.race([
            navigator.mediaDevices.getUserMedia({
              video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
              audio: false,
            }),
            new Promise<MediaStream>((_, reject) => {
              window.setTimeout(() => {
                reject(new DOMException('Camera timed out', 'NotFoundError'));
              }, 6000);
            }),
          ]);
        } catch (err) {
          this.error.set(this.locale.t(cameraErrorKey(err)));
          await this.stop();
          return;
        }
        video.src = '';
        video.srcObject = this.stream;
        await video.play();
      }

      try {
        await this.prepareEngine();
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        this.error.set(this.locale.t('vision.modelLoadFailed', { detail }));
        await this.stop();
        return;
      }
      this.running.set(true);
      this.detailsOpen.set(true);
      this.fpsWindowStart = performance.now();
      this.frames = 0;
      this.fpsHistory.length = 0;
      this.dropped.set(0);
      this.loop();
      this.statusVisible.set(true);
      this.status.set(
        this.locale.t('vision.statusRunning', {
          mode: this.isMainThreadOverlay()
            ? this.overlay()
            : this.sabPath()
              ? 'SAB'
              : this.mode(),
        }),
      );
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : this.locale.t('vision.camGeneric'));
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
    this.handLandmarks = [];
    this.resetHandGestureState();
    this.handGesture.set('idle');
    this.handTransform.set(defaultHandTransform());
    this.detections.set(0);
    this.backend.set('idle');
    this.gpuFallback.set(null);
    this.loadProgress.set(null);
    this.sabPath.set(false);
    this.sab = null;
    this.inferSamples.length = 0;
    this.inferP50.set(0);
    this.inferP95.set(0);
    this.frameTick = 0;

    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    const video = this.videoRef?.nativeElement;
    if (video) {
      video.srcObject = null;
      video.removeAttribute('src');
      video.load();
    }
    this.revokeVideo();

    await this.releaseEngine();
    if (!this.destroyed) {
      this.status.set(this.locale.t('vision.statusStopped'));
      this.statusVisible.set(true);
    }
  }

  /**
   * Release ORT sessions (WASM heap / WebGPU buffers) before dropping references.
   * The worker is asked to dispose first; terminate is the backstop, not the release.
   */
  private async releaseEngine(): Promise<void> {
    const worker = this.worker;
    this.worker = null;
    if (worker) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, VISION_CONFIG.disposeTimeoutMs);
        worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
          if (event.data.type === 'disposed') {
            clearTimeout(timer);
            resolve();
          }
        };
        worker.onerror = () => {
          clearTimeout(timer);
          resolve();
        };
        const msg: WorkerInMessage = { type: 'dispose' };
        worker.postMessage(msg);
      });
      worker.terminate();
    }
    const sessions = Array.from(this.mainSessions.values());
    this.mainSessions.clear();
    await Promise.all(sessions.map((s) => s.dispose()));
    if (this.handsSession) {
      await this.handsSession.dispose();
      this.handsSession = null;
    }
  }

  /** Face + Hands stay on the main thread (no YOLO worker). */
  isMainThreadOverlay(): boolean {
    const o = this.overlay();
    return o === 'face' || o === 'hands';
  }

  private isUserFacingOverlay(): boolean {
    return this.isMainThreadOverlay();
  }

  resetHandPreview(): void {
    this.resetHandGestureState();
    this.handTransform.set(defaultHandTransform());
    this.handGesture.set('idle');
  }

  private resetHandGestureState(): void {
    this.handWasPinching = false;
    this.handLastPinchDist = null;
    this.handLastPalm = null;
  }

  async onModeChange(mode: ConcurrencyMode): Promise<void> {
    this.mode.set(mode);
    if (!this.running() || this.isMainThreadOverlay()) {
      return;
    }
    await this.swapEngine();
  }

  async onOverlayChange(overlay: OverlayMode): Promise<void> {
    this.sfx.playBeep();
    this.overlay.set(overlay);
    if (!this.running()) {
      return;
    }
    await this.swapEngine();
  }

  private async swapEngine(): Promise<void> {
    this.busy.set(false);
    this.error.set(null);
    try {
      await this.prepareEngine();
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      this.error.set(this.locale.t('vision.modelLoadFailed', { detail }));
      await this.stop();
    }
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
      this.statusVisible.set(true);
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

  /** “Both” really loads both models and alternates them per inference. */
  private tasksForOverlay(): YoloTask[] {
    switch (this.overlay()) {
      case 'detect':
        return ['detect'];
      case 'both':
        return ['detect', 'pose'];
      default:
        return ['pose'];
    }
  }

  private modelUrlForTask(task: YoloTask): string {
    if (task === 'pose') {
      const pose =
        this.manifest.find((model) => model.task === 'pose' && model.id.startsWith(this.modelId())) ??
        this.manifest.find((model) => model.task === 'pose');
      return pose?.url ?? '/models/yolov8n-pose.onnx';
    }
    const detect =
      this.manifest.find((model) => model.id === this.modelId() && model.task === 'detect') ??
      this.manifest.find((model) => model.task === 'detect');
    return detect?.url ?? '/models/yolov8n.onnx';
  }

  /** Which task the next inference runs; alternates only in “Both”. */
  private pickTask(): YoloTask {
    const tasks = this.tasksForOverlay();
    if (tasks.length === 1) {
      return tasks[0];
    }
    const task = this.nextTask;
    this.nextTask = task === 'detect' ? 'pose' : 'detect';
    return task;
  }

  private async prepareEngine(): Promise<void> {
    this.backend.set('starting');
    this.gpuFallback.set(null);
    await this.releaseEngine();
    this.sab = null;
    this.sabPath.set(false);
    this.boxes = [];
    this.poses = [];
    this.faces = [];
    this.handLandmarks = [];
    this.nextTask = 'detect';
    this.lastFaceAt = 0;
    this.lastHandsAt = 0;
    this.resetHandGestureState();

    if (this.overlay() === 'face') {
      await ensureFaceModels();
      this.backend.set('face-api');
      this.loadProgress.set(null);
      return;
    }

    if (this.overlay() === 'hands') {
      if (VISION_CONFIG.useGestureRecognizer) {
        const session = new GestureRecognizerSession();
        await session.init();
        this.handsSession = session;
      } else {
        const session = new HandsSession();
        await session.init();
        this.handsSession = session;
      }
      this.backend.set('mediapipe');
      this.loadProgress.set(null);
      this.handTransform.set(defaultHandTransform());
      this.handGesture.set('idle');
      this.lastBridgeKind = null;
      return;
    }

    for (const wasmUrl of VISION_CONFIG.wasmUrls) {
      try {
        await loadModelBytes(wasmUrl, () => undefined);
      } catch {
        /* ORT fetches wasm itself; a cache miss is not fatal */
      }
    }

    const models: WorkerModel[] = [];
    for (const task of this.tasksForOverlay()) {
      const modelUrl = this.modelUrlForTask(task);
      const bytes = await loadModelBytes(modelUrl, (ratio, cached) => this.onLoadProgress(ratio, cached));
      models.push({ task, modelUrl, bytes });
    }
    const tune = this.currentTune();
    if (this.mode() === 'worker') {
      const worker = new Worker(new URL('./yolo.worker', import.meta.url), { type: 'module' });
      this.worker = worker;
      await new Promise<void>((resolve, reject) => {
        worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
          const msg = event.data;
          if (msg.type === 'ready') {
            this.backend.set(msg.backend);
            this.gpuFallback.set(msg.gpuFallback);
            this.sabPath.set(!!msg.sab && !!crossOriginIsolated);
            resolve();
          } else if (msg.type === 'error') {
            if (this.backend() === 'starting') {
              reject(new Error(msg.message));
            } else {
              this.error.set(this.locale.t('vision.inferFailed', { detail: msg.message }));
              this.busy.set(false);
            }
          } else if (msg.type === 'result') {
            this.onInferResult(msg.task, msg.boxes, msg.poses, msg.ms, msg.backend);
          }
        };
        worker.onerror = (e) => reject(e.error ?? new Error('Worker error'));
        const init: WorkerInMessage = { type: 'init', models, preferWebGpu: true, tune };
        const transfer = models.flatMap((model) => (model.bytes ? [model.bytes] : []));
        worker.postMessage(init, transfer);
      });
      this.loadProgress.set(null);
      return;
    }

    for (const model of models) {
      const session = new YoloSession();
      const source = model.bytes ?? model.modelUrl;
      if (!source) {
        throw new Error(`No weights for ${model.task}`);
      }
      const result = await session.init(source, true, model.task);
      session.setTune(tune);
      this.mainSessions.set(model.task, session);
      this.backend.set(result.backend);
      this.gpuFallback.set(result.gpuFallback);
    }
    this.sabPath.set(false);
    this.loadProgress.set(null);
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
    // Reduced motion: keep the numeric FPS, do not animate the trend line.
    if (!preferReducedMotion()) {
      this.drawFpsSparkline();
    }
    const low = value < VISION_CONFIG.fpsLow;
    const high = value > VISION_CONFIG.fpsHigh;
    this.lowStreak = low ? this.lowStreak + 1 : 0;
    this.highStreak = high ? this.highStreak + 1 : 0;
    const streakReady = this.lowStreak >= VISION_CONFIG.fpsStreak || this.highStreak >= VISION_CONFIG.fpsStreak;
    const next = nextInputSize(this.inputSize(), value, streakReady);
    if (next !== this.inputSize()) {
      this.inputSize.set(next);
      this.lowStreak = 0;
      this.highStreak = 0;
      this.postTune();
    }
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
    ctx.strokeStyle = this.overlayStroke();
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
    if (!this.isMainThreadOverlay()) {
      const stride = inferStride(this.inputSize());
      const skip = this.frameTick % stride !== 0;
      this.frameTick += 1;
      if (skip) {
        return;
      }
    }
    if (this.busy()) {
      this.dropped.update((n) => n + 1);
      return;
    }
    if (this.overlay() === 'face') {
      // face-api has no worker port: cap cadence so the main thread keeps painting.
      if (performance.now() - this.lastFaceAt < VISION_CONFIG.faceMinIntervalMs) {
        return;
      }
      this.lastFaceAt = performance.now();
    } else if (this.overlay() === 'hands') {
      if (performance.now() - this.lastHandsAt < VISION_CONFIG.handsMinIntervalMs) {
        return;
      }
      this.lastHandsAt = performance.now();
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

      if (this.overlay() === 'hands') {
        const started = performance.now();
        const session = this.handsSession;
        if (!session) {
          this.busy.set(false);
          return;
        }
        let landmarks: HandLandmark[] = [];
        let canned: GestureLabel | null = null;
        if (session instanceof GestureRecognizerSession) {
          const hands = session.detect(this.videoRef.nativeElement, started);
          const first = hands[0];
          if (first?.landmarks.length) {
            landmarks = first.landmarks;
            canned = first.score >= 0.5 ? first.canned : null;
          }
        } else {
          const hands = session.detect(this.videoRef.nativeElement, started);
          const first = hands[0];
          if (first?.landmarks.length) {
            landmarks = first.landmarks;
          }
        }
        if (landmarks.length) {
          this.handLandmarks = landmarks;
          const result = applyHandGesture({
            landmarks,
            prev: this.handTransform(),
            wasPinching: this.handWasPinching,
            lastPinchDist: this.handLastPinchDist,
            lastPalm: this.handLastPalm,
          });
          this.handWasPinching = result.wasPinching;
          this.handLastPinchDist = result.lastPinchDist;
          this.handLastPalm = result.lastPalm;
          this.handTransform.set(result.transform);
          const publishedKind = bridgeKindFromLabels(result.kind, canned);
          this.handGesture.set(
            publishedKind === 'open_palm' || publishedKind === 'palm'
              ? 'palm'
              : publishedKind === 'closed_fist' || publishedKind === 'pinch'
                ? 'pinch'
                : result.kind,
          );
          if (VISION_CONFIG.gestureBridgeEnabled && GESTURE_BRIDGE_KINDS.has(publishedKind)) {
            const edgeOnly =
              publishedKind === 'palm' ||
              publishedKind === 'open_palm' ||
              publishedKind === 'victory' ||
              publishedKind === 'thumb_up' ||
              publishedKind === 'thumb_down';
            if (!edgeOnly || this.lastBridgeKind !== publishedKind) {
              this.gestureBridge.publish(publishedKind, {
                dx: result.palmDelta?.dx,
                dy: result.palmDelta?.dy,
                scaleRatio: result.scaleRatio ?? undefined,
              });
            }
            this.lastBridgeKind = publishedKind;
          }
          this.detections.set(1);
        } else {
          this.handLandmarks = [];
          this.resetHandGestureState();
          this.handGesture.set('idle');
          this.lastBridgeKind = null;
          this.detections.set(0);
        }
        this.inferMs.set(Math.round(performance.now() - started));
        this.backend.set('mediapipe');
        this.busy.set(false);
        return;
      }

      if (this.mode() === 'worker' && this.worker) {
        const requestId = ++this.requestId;
        const task = this.pickTask();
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
            task,
            width: canvas.width,
            height: canvas.height,
            frameId: this.sabFrameId,
            buffer: sab,
          };
          this.worker.postMessage(msg);
          return;
        }

        const bitmap = await createImageBitmap(canvas);
        const msg: WorkerInMessage = { type: 'infer', requestId, task, bitmap };
        this.worker.postMessage(msg, [bitmap]);
        return;
      }

      const task = this.pickTask();
      const session = this.mainSessions.get(task);
      if (session) {
        const ctx = canvas.getContext('2d')!;
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const { boxes, poses, ms } = await session.inferImageData(image);
        this.onInferResult(task, boxes, poses, ms, session.backend);
      } else {
        this.busy.set(false);
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      this.error.set(this.locale.t('vision.inferFailed', { detail }));
      this.busy.set(false);
    }
  }

  /**
   * In “Both” each task refreshes only its own layer, so boxes and skeletons
   * from alternate frames stay on screen together.
   */
  private onInferResult(
    task: YoloTask,
    boxes: Detection[],
    poses: PoseDetection[],
    ms: number,
    backend: OrtBackend,
  ): void {
    const overlay = this.overlay();
    if (task === 'detect') {
      this.boxes = boxes;
      if (overlay === 'detect') {
        this.poses = [];
      }
    } else {
      this.poses = poses;
      if (overlay === 'pose') {
        this.boxes = boxes;
      }
    }
    this.detections.set(overlay === 'pose' ? this.poses.length : this.boxes.length);
    this.inferMs.set(Math.round(ms));
    this.inferSamples.push(ms);
    if (this.inferSamples.length > 40) {
      this.inferSamples.shift();
    }
    this.inferP50.set(Math.round(percentile(this.inferSamples, 50)));
    this.inferP95.set(Math.round(percentile(this.inferSamples, 95)));
    this.backend.set(backend);
    this.busy.set(false);
  }

  onScoreChange(raw: string | number): void {
    this.scoreThreshold.set(clampScore(raw));
    this.postTune();
  }

  onIouChange(raw: string | number): void {
    const value = Number(raw);
    const step = VISION_CONFIG.iouStep;
    const snapped = Math.round(value / step) * step;
    const clamped = Math.min(VISION_CONFIG.iouMax, Math.max(VISION_CONFIG.iouMin, snapped));
    this.iouThreshold.set(Number(clamped.toFixed(2)));
    this.postTune();
  }

  onModelChange(id: string): void {
    this.modelId.set(id);
    if (this.running()) {
      void this.restartEngine();
    }
  }

  onVideoFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    const url = URL.createObjectURL(file);
    void this.start(url);
  }

  snapshot(): void {
    const canvas = this.canvasRef.nativeElement;
    canvas.toBlob((blob) => {
      if (!blob) {
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'vision-snapshot.png';
      link.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  }

  private async loadModelChoices(): Promise<void> {
    try {
      const manifest = await loadManifest();
      this.manifest = manifest.models;
      this.detectModels.set(manifest.models.filter((model) => model.task === 'detect'));
    } catch {
      this.manifest = [];
      this.detectModels.set([]);
    }
  }

  private onLoadProgress(ratio: number, cached: boolean): void {
    this.loadProgress.set(ratio);
    this.loadCached.set(cached);
    this.statusVisible.set(true);
    this.status.set(
      cached
        ? this.locale.t('vision.loadCached')
        : this.locale.t('vision.loading', { pct: String(Math.round(ratio * 100)) }),
    );
  }

  private currentTune(): InferTune {
    return {
      scoreThreshold: this.scoreThreshold(),
      iouThreshold: this.iouThreshold(),
      inputSize: this.inputSize(),
      keypointThreshold: VISION_CONFIG.keypointThreshold,
    };
  }

  private postTune(): void {
    const tune = this.currentTune();
    this.worker?.postMessage({ type: 'tune', tune } satisfies WorkerInMessage);
    for (const session of this.mainSessions.values()) {
      session.setTune(tune);
    }
  }

  private async restartEngine(): Promise<void> {
    if (!this.running()) {
      return;
    }
    this.busy.set(true);
    try {
      await this.releaseEngine();
      await this.prepareEngine();
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      this.error.set(this.locale.t('vision.modelLoadFailed', { detail }));
      await this.stop();
    } finally {
      this.busy.set(false);
    }
  }

  private revokeVideo(): void {
    if (this.videoObjectUrl) {
      URL.revokeObjectURL(this.videoObjectUrl);
      this.videoObjectUrl = null;
    }
  }

  private drawOverlay(ctx: CanvasRenderingContext2D): void {
    const mode = this.overlay();
    if (mode === 'face') {
      this.drawFaces(ctx);
      return;
    }
    if (mode === 'hands') {
      this.drawHands(ctx);
      return;
    }
    if (mode === 'detect' || mode === 'both') {
      this.drawBoxes(ctx);
    }
    if (mode === 'pose' || mode === 'both') {
      this.drawPoses(ctx);
    }
  }

  private overlayStroke(): string {
    return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#1a3cff';
  }

  private overlayIce(): string {
    return getComputedStyle(document.documentElement).getPropertyValue('--accent-ice').trim() || '#a8d8ff';
  }

  private overlayText(): string {
    return getComputedStyle(document.documentElement).getPropertyValue('--on-brand').trim() || '#f3f7ff';
  }

  private drawFaces(ctx: CanvasRenderingContext2D): void {
    const stroke = this.overlayStroke();
    ctx.shadowColor = stroke;
    ctx.shadowBlur = 6;
    for (const face of this.faces) {
      const { x, y, width, height } = face.box;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, width, height);
      ctx.shadowBlur = 0;
      const pct = (face.score * 100).toFixed(0);
      const label = `${face.label} ${pct}%`;
      ctx.font = '600 12px Sora, sans-serif';
      const tw = ctx.measureText(label).width + 8;
      ctx.fillStyle = 'rgba(11, 26, 74, 0.85)';
      ctx.fillRect(x, Math.max(0, y - 18), tw, 18);
      ctx.fillStyle = this.overlayText();
      ctx.fillText(label, x + 4, Math.max(12, y - 5));
      ctx.shadowBlur = 6;
    }
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  }

  private drawHands(ctx: CanvasRenderingContext2D): void {
    const landmarks = this.handLandmarks;
    if (landmarks.length < 21) {
      return;
    }
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const stroke = this.overlayStroke();
    const ice = this.overlayIce();
    ctx.lineWidth = 2;
    ctx.strokeStyle = ice;
    ctx.shadowColor = ice;
    ctx.shadowBlur = 4;
    for (const [a, b] of HAND_CONNECTIONS) {
      const pa = landmarks[a];
      const pb = landmarks[b];
      if (!pa || !pb) {
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(pa.x * w, pa.y * h);
      ctx.lineTo(pb.x * w, pb.y * h);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    for (const p of landmarks) {
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowColor = 'transparent';
  }

  private drawBoxes(ctx: CanvasRenderingContext2D): void {
    const stroke = this.overlayStroke();
    ctx.shadowColor = stroke;
    ctx.shadowBlur = 6;
    for (const box of this.boxes) {
      const x = box.x1;
      const y = box.y1;
      const w = box.x2 - box.x1;
      const h = box.y2 - box.y1;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      ctx.shadowBlur = 0;
      const label = `${box.label} ${(box.score * 100).toFixed(0)}%`;
      ctx.font = '600 12px Sora, sans-serif';
      const tw = ctx.measureText(label).width + 8;
      ctx.fillStyle = 'rgba(11, 26, 74, 0.85)';
      ctx.fillRect(x, Math.max(0, y - 18), tw, 18);
      ctx.fillStyle = this.overlayText();
      ctx.fillText(label, x + 4, Math.max(12, y - 5));
      ctx.shadowBlur = 6;
    }
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  }

  private drawPoses(ctx: CanvasRenderingContext2D): void {
    const iceColor = this.overlayIce();
    const accentColor = this.overlayStroke();
    ctx.shadowColor = iceColor;
    ctx.shadowBlur = 4;
    for (const pose of this.poses) {
      ctx.strokeStyle = iceColor;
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
      ctx.shadowBlur = 0;
      for (const k of pose.keypoints) {
        if (!k.score) {
          continue;
        }
        ctx.fillStyle = accentColor;
        ctx.beginPath();
        ctx.arc(k.x, k.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 4;
    }
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  }
}
