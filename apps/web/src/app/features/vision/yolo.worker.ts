/// <reference lib="webworker" />

import { GpuFallback, InferTune, YoloSession, YoloTask } from './yolo-session';
import type { Detection, OrtBackend, PoseDetection } from './yolo-core';

export interface WorkerModel {
  task: YoloTask;
  modelUrl?: string;
  bytes?: ArrayBuffer;
}

export type WorkerInMessage =
  | { type: 'init'; models: WorkerModel[]; preferWebGpu: boolean; tune: InferTune }
  | { type: 'tune'; tune: InferTune }
  | { type: 'infer'; requestId: number; task: YoloTask; bitmap: ImageBitmap }
  | {
      type: 'inferSab';
      requestId: number;
      task: YoloTask;
      width: number;
      height: number;
      frameId: number;
      buffer: SharedArrayBuffer;
    }
  | { type: 'dispose' };

export type WorkerOutMessage =
  | { type: 'ready'; backend: OrtBackend; gpuFallback: GpuFallback; sab: boolean }
  | {
      type: 'result';
      requestId: number;
      task: YoloTask;
      boxes: Detection[];
      poses: PoseDetection[];
      ms: number;
      backend: OrtBackend;
    }
  | { type: 'disposed' }
  | { type: 'error'; message: string };

/** One session per task so “Both” can alternate detect / pose without reloading. */
const sessions = new Map<YoloTask, YoloSession>();
const HEADER_INTS = 2; // [readyFlag, frameId]

async function bitmapToImageData(bitmap: ImageBitmap): Promise<ImageData> {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  bitmap.close();
  return data;
}

function sabToImageData(buffer: SharedArrayBuffer, width: number, height: number): ImageData {
  const view = new Uint8ClampedArray(buffer, HEADER_INTS * 4);
  return new ImageData(view.slice(0, width * height * 4), width, height);
}

async function disposeAll(): Promise<void> {
  const pending = Array.from(sessions.values()).map((s) => s.dispose());
  sessions.clear();
  await Promise.all(pending);
}

function sessionFor(task: YoloTask): YoloSession {
  const session = sessions.get(task);
  if (!session) {
    throw new Error(`No ${task} session loaded`);
  }
  return session;
}

async function runAndPost(task: YoloTask, requestId: number, image: ImageData): Promise<void> {
  const session = sessionFor(task);
  const { boxes, poses, ms } = await session.inferImageData(image);
  const out: WorkerOutMessage = {
    type: 'result',
    requestId,
    task,
    boxes,
    poses,
    ms,
    backend: session.backend,
  };
  self.postMessage(out);
}

self.onmessage = async (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  try {
    if (msg.type === 'init') {
      await disposeAll();
      let backend: OrtBackend = 'wasm';
      let gpuFallback: GpuFallback = 'not-requested';
      for (const model of msg.models) {
        const session = new YoloSession();
        const source = model.bytes ?? model.modelUrl;
        if (!source) {
          throw new Error(`No weights for ${model.task}`);
        }
        const result = await session.init(source, msg.preferWebGpu, model.task);
        session.setTune(msg.tune);
        sessions.set(model.task, session);
        backend = result.backend;
        gpuFallback = result.gpuFallback;
      }
      const out: WorkerOutMessage = {
        type: 'ready',
        backend,
        gpuFallback,
        sab: typeof SharedArrayBuffer !== 'undefined',
      };
      self.postMessage(out);
      return;
    }

    if (msg.type === 'tune') {
      for (const session of sessions.values()) {
        session.setTune(msg.tune);
      }
      return;
    }

    if (msg.type === 'dispose') {
      await disposeAll();
      const out: WorkerOutMessage = { type: 'disposed' };
      self.postMessage(out);
      return;
    }

    if (msg.type === 'infer') {
      const image = await bitmapToImageData(msg.bitmap);
      await runAndPost(msg.task, msg.requestId, image);
      return;
    }

    if (msg.type === 'inferSab') {
      const ints = new Int32Array(msg.buffer);
      // Wait briefly for producer ready flag (1)
      let spins = 0;
      while (Atomics.load(ints, 0) !== 1 && spins < 200) {
        Atomics.wait(ints, 0, 0, 1);
        spins += 1;
      }
      if (Atomics.load(ints, 1) !== msg.frameId) {
        // Stale frame — skip
        Atomics.store(ints, 0, 0);
        return;
      }
      const image = sabToImageData(msg.buffer, msg.width, msg.height);
      Atomics.store(ints, 0, 0);
      await runAndPost(msg.task, msg.requestId, image);
    }
  } catch (err) {
    const out: WorkerOutMessage = {
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(out);
  }
};

export default null;
