import { VISION_CONFIG } from './vision.config';

export interface VisionModelEntry {
  id: string;
  task: 'detect' | 'pose';
  url: string;
  bytes: number;
  label: string;
}

export interface VisionManifest {
  models: VisionModelEntry[];
}

export async function loadManifest(url = VISION_CONFIG.manifestUrl): Promise<VisionManifest> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`manifest HTTP ${response.status}`);
  }
  return (await response.json()) as VisionManifest;
}

/**
 * Cache Storage for model bytes. A hit resolves immediately (second Start skips the download).
 * A miss streams the body and reports 0..1 before storing the response.
 */
export async function loadModelBytes(
  url: string,
  onProgress: (ratio: number, cached: boolean) => void,
): Promise<ArrayBuffer> {
  const key = new URL(url, location.origin).href;
  const cache = await caches.open(VISION_CONFIG.modelCacheName);
  const hit = await cache.match(key);
  if (hit) {
    onProgress(1, true);
    return hit.arrayBuffer();
  }

  const response = await fetch(key);
  if (!response.ok || !response.body) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }
  const total = Number(response.headers.get('content-length') || 0);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      if (total > 0) {
        onProgress(Math.min(1, loaded / total), false);
      }
    }
  }
  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const buffer = bytes.buffer;
  await cache.put(
    key,
    new Response(buffer.slice(0), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(buffer.byteLength),
      },
    }),
  );
  onProgress(1, false);
  return buffer;
}
