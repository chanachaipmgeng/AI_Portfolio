import type { InferenceSession, Tensor } from 'onnxruntime-web';

import {
  Detection,
  OrtBackend,
  letterboxImageData,
  parseYoloOutput,
} from './yolo-core';

type OrtModule = typeof import('onnxruntime-web');

export class YoloSession {
  private session: InferenceSession | null = null;
  private inputName = 'images';
  private ort: OrtModule | null = null;
  backend: OrtBackend = 'wasm';

  async init(modelUrl: string, preferWebGpu: boolean): Promise<OrtBackend> {
    this.ort = await this.loadOrt(preferWebGpu);
    this.ort.env.wasm.wasmPaths = '/ort/';
    this.ort.env.wasm.numThreads = Math.min(4, navigator.hardwareConcurrency || 2);

    if (preferWebGpu && (await this.webGpuAvailable())) {
      try {
        this.session = await this.ort.InferenceSession.create(modelUrl, {
          executionProviders: ['webgpu'],
        });
        this.backend = 'webgpu';
        this.captureInputName();
        return this.backend;
      } catch {
        // Fall through to WASM
      }
    }

    this.ort = await this.loadOrt(false);
    this.ort.env.wasm.wasmPaths = '/ort/';
    this.ort.env.wasm.numThreads = Math.min(4, navigator.hardwareConcurrency || 2);
    this.session = await this.ort.InferenceSession.create(modelUrl, {
      executionProviders: ['wasm'],
    });
    this.backend = 'wasm';
    this.captureInputName();
    return this.backend;
  }

  async inferImageData(image: ImageData): Promise<{ boxes: Detection[]; ms: number }> {
    if (!this.session || !this.ort) {
      throw new Error('YOLO session not initialized');
    }
    const started = performance.now();
    const { tensor, meta } = letterboxImageData(image, 640);
    const input = new this.ort.Tensor('float32', tensor, [1, 3, 640, 640]);
    const feeds: Record<string, Tensor> = { [this.inputName]: input };
    const results = await this.session.run(feeds);
    const outName = this.session.outputNames[0];
    const output = results[outName];
    const boxes = parseYoloOutput(
      output.data as Float32Array,
      output.dims,
      meta,
    );
    return { boxes, ms: performance.now() - started };
  }

  private captureInputName(): void {
    if (this.session?.inputNames?.length) {
      this.inputName = this.session.inputNames[0];
    }
  }

  private async webGpuAvailable(): Promise<boolean> {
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
