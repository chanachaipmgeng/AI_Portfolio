/// <reference lib="webworker" />

import { YoloSession } from './yolo-session';
import type { Detection, OrtBackend } from './yolo-core';

export type WorkerInMessage =
  | { type: 'init'; modelUrl: string; preferWebGpu: boolean }
  | { type: 'infer'; requestId: number; bitmap: ImageBitmap };

export type WorkerOutMessage =
  | { type: 'ready'; backend: OrtBackend }
  | { type: 'result'; requestId: number; boxes: Detection[]; ms: number; backend: OrtBackend }
  | { type: 'error'; message: string };

const session = new YoloSession();

async function bitmapToImageData(bitmap: ImageBitmap): Promise<ImageData> {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  bitmap.close();
  return data;
}

self.onmessage = async (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  try {
    if (msg.type === 'init') {
      const backend = await session.init(msg.modelUrl, msg.preferWebGpu);
      const out: WorkerOutMessage = { type: 'ready', backend };
      self.postMessage(out);
      return;
    }

    if (msg.type === 'infer') {
      const image = await bitmapToImageData(msg.bitmap);
      const { boxes, ms } = await session.inferImageData(image);
      const out: WorkerOutMessage = {
        type: 'result',
        requestId: msg.requestId,
        boxes,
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
