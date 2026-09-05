/// <reference lib="webworker" />

import { YoloSession, YoloTask } from './yolo-session';
import type { Detection, OrtBackend, PoseDetection } from './yolo-core';

export type WorkerInMessage =
  | { type: 'init'; modelUrl: string; preferWebGpu: boolean; task: YoloTask }
  | { type: 'infer'; requestId: number; bitmap: ImageBitmap }
  | {
      type: 'inferSab';
      requestId: number;
      width: number;
      height: number;
      frameId: number;
      buffer: SharedArrayBuffer;
    };

export type WorkerOutMessage =
  | { type: 'ready'; backend: OrtBackend; sab: boolean }
  | {
      type: 'result';
      requestId: number;
      boxes: Detection[];
      poses: PoseDetection[];
      ms: number;
      backend: OrtBackend;
    }
  | { type: 'error'; message: string };

const session = new YoloSession();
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

self.onmessage = async (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  try {
    if (msg.type === 'init') {
      const backend = await session.init(msg.modelUrl, msg.preferWebGpu, msg.task);
      const out: WorkerOutMessage = {
        type: 'ready',
        backend,
        sab: typeof SharedArrayBuffer !== 'undefined',
      };
      self.postMessage(out);
      return;
    }

    if (msg.type === 'infer') {
      const image = await bitmapToImageData(msg.bitmap);
      const { boxes, poses, ms } = await session.inferImageData(image);
      const out: WorkerOutMessage = {
        type: 'result',
        requestId: msg.requestId,
        boxes,
        poses,
        ms,
        backend: session.backend,
      };
      self.postMessage(out);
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
      const { boxes, poses, ms } = await session.inferImageData(image);
      const out: WorkerOutMessage = {
        type: 'result',
        requestId: msg.requestId,
        boxes,
        poses,
        ms,
        backend: session.backend,
      };
      self.postMessage(out);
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
