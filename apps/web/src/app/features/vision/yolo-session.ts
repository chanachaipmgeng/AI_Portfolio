import type { InferenceSession, Tensor } from 'onnxruntime-web';

import { VISION_CONFIG } from './vision.config';
import {
  Detection,
  OrtBackend,
  PoseDetection,
  parseYoloOutput,
  parseYoloPoseOutput,
  tensorForModel,
} from './yolo-core';

type OrtModule = typeof import('onnxruntime-web');

export type YoloTask = 'detect' | 'pose';

/** Why WebGPU was not used — shown in the Details meters, never silent. */
export type GpuFallback =
  | 'none' // webgpu is active
  | 'not-requested'
  | 'no-navigator-gpu'
  | 'session-failed';

export interface YoloInitResult {
  backend: OrtBackend;
  gpuFallback: GpuFallback;
}

export interface InferTune {
  inputSize: number;
  scoreThreshold: number;
  iouThreshold: number;
  keypointThreshold: number;
}

function defaultTune(): InferTune {
  return {
    inputSize: VISION_CONFIG.inputSize,
    scoreThreshold: VISION_CONFIG.scoreThreshold,
    iouThreshold: VISION_CONFIG.iouThreshold,
    keypointThreshold: VISION_CONFIG.keypointThreshold,
  };
}

function sessionWeights(model: string | ArrayBuffer): string | Uint8Array {
  return typeof model === 'string' ? model : new Uint8Array(model);
}

async function createSession(
  ort: OrtModule,
  weights: string | Uint8Array,
  executionProviders: string[],
): Promise<InferenceSession> {
  const options = { executionProviders };
  if (typeof weights === 'string') {
    return ort.InferenceSession.create(weights, options);
  }
  return ort.InferenceSession.create(weights, options);
}

export class YoloSession {
  private session: InferenceSession | null = null;
  private inputName = 'images';
  private ort: OrtModule | null = null;
  private task: YoloTask = 'detect';
  private tune: InferTune = defaultTune();
  backend: OrtBackend = 'wasm';
  gpuFallback: GpuFallback = 'not-requested';

  setTune(tune: InferTune): void {
    this.tune = tune;
  }

  async init(
    model: string | ArrayBuffer,
    preferWebGpu: boolean,
    task: YoloTask = 'detect',
  ): Promise<YoloInitResult> {
    await this.dispose();
    this.task = task;
    const isolated = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated;
    const threads = isolated ? Math.min(VISION_CONFIG.maxWasmThreads, navigator.hardwareConcurrency || 2) : 1;

    this.gpuFallback = preferWebGpu ? 'no-navigator-gpu' : 'not-requested';
    const weights = sessionWeights(model);
    if (preferWebGpu && this.webGpuAvailable()) {
      this.ort = await this.loadOrt(true);
      this.ort.env.wasm.wasmPaths = '/ort/';
      this.ort.env.wasm.numThreads = threads;
      try {
        this.session = await createSession(this.ort, weights, ['webgpu']);
        this.backend = 'webgpu';
        this.gpuFallback = 'none';
        this.captureInputName();
        return { backend: this.backend, gpuFallback: this.gpuFallback };
      } catch {
        this.gpuFallback = 'session-failed';
      }
    }

    this.ort = await this.loadOrt(false);
    this.ort.env.wasm.wasmPaths = '/ort/';
    this.ort.env.wasm.numThreads = threads;
    this.session = await createSession(this.ort, weights, ['wasm']);
    this.backend = 'wasm';
    this.captureInputName();
    return { backend: this.backend, gpuFallback: this.gpuFallback };
  }

  /** Release ORT (WASM heap / WebGPU buffers). Safe to call twice. */
  async dispose(): Promise<void> {
    const session = this.session;
    this.session = null;
    if (!session) {
      return;
    }
    try {
      await session.release();
    } catch {
      /* already released */
    }
  }

  get ready(): boolean {
    return !!this.session;
  }

  async inferImageData(image: ImageData): Promise<{ boxes: Detection[]; poses: PoseDetection[]; ms: number }> {
    if (!this.session || !this.ort) {
      throw new Error('YOLO session not initialized');
    }
    const started = performance.now();
    const requested = this.tune.inputSize;
    const { tensor, meta } = tensorForModel(image, requested);
    const modelSize = VISION_CONFIG.modelInputSize;
    const input = new this.ort.Tensor('float32', tensor, [1, 3, modelSize, modelSize]);
    const feeds: Record<string, Tensor> = { [this.inputName]: input };
    const results = await this.session.run(feeds);
    const outName = this.session.outputNames[0];
    const output = results[outName];
    const data = output.data as Float32Array;
    if (this.task === 'pose') {
      const poses = parseYoloPoseOutput(
        data,
        output.dims,
        meta,
        this.tune.scoreThreshold,
        this.tune.iouThreshold,
        this.tune.keypointThreshold,
      );
      const boxes: Detection[] = poses.map((p) => ({
        x1: p.x1,
        y1: p.y1,
        x2: p.x2,
        y2: p.y2,
        score: p.score,
        classId: 0,
        label: 'person',
      }));
      return { boxes, poses, ms: performance.now() - started };
    }
    const boxes = parseYoloOutput(data, output.dims, meta, this.tune.scoreThreshold, this.tune.iouThreshold);
    return { boxes, poses: [], ms: performance.now() - started };
  }

  private captureInputName(): void {
    if (this.session?.inputNames?.length) {
      this.inputName = this.session.inputNames[0];
    }
  }

  private webGpuAvailable(): boolean {
    return typeof navigator !== 'undefined' && !!(navigator as Navigator & { gpu?: unknown }).gpu;
  }

  private async loadOrt(preferWebGpu: boolean): Promise<OrtModule> {
    if (preferWebGpu) {
      try {
        return await import('onnxruntime-web/webgpu');
      } catch {
        return await import('onnxruntime-web/wasm');
      }
    }
    return await import('onnxruntime-web/wasm');
  }
}
