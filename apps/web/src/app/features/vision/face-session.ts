import * as faceapi from '@vladmandic/face-api';

import { VISION_CONFIG } from './vision.config';

export const FACE_MODELS_URL = '/models/face-api';
export const FACE_DESCRIPTOR_DIM = 128;
export const FACE_MATCH_THRESHOLD = VISION_CONFIG.faceMatchThreshold;

export type FaceMatch = {
  box: { x: number; y: number; width: number; height: number };
  label: string;
  score: number;
  descriptor: Float32Array;
};

let loadPromise: Promise<void> | null = null;

export async function ensureFaceModels(modelUrl = FACE_MODELS_URL): Promise<void> {
  if (!loadPromise) {
    loadPromise = (async () => {
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(modelUrl),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri(modelUrl),
        faceapi.nets.faceRecognitionNet.loadFromUri(modelUrl),
      ]);
    })().catch((err) => {
      loadPromise = null;
      throw err;
    });
  }
  await loadPromise;
}

export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = Math.min(a.length, b.length);
  if (!n) {
    return 0;
  }
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i += 1) {
    const x = a[i]!;
    const y = b[i]!;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na <= 0 || nb <= 0) {
    return 0;
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export async function detectFaces(
  input: HTMLVideoElement | HTMLCanvasElement,
): Promise<FaceMatch[]> {
  await ensureFaceModels();
  const detections = await faceapi
    .detectAllFaces(
      input,
      new faceapi.TinyFaceDetectorOptions({
        inputSize: VISION_CONFIG.faceInputSize,
        scoreThreshold: VISION_CONFIG.faceScoreThreshold,
      }),
    )
    .withFaceLandmarks(true)
    .withFaceDescriptors();

  return detections.map((det) => {
    const box = det.detection.box;
    return {
      box: { x: box.x, y: box.y, width: box.width, height: box.height },
      label: 'unknown',
      score: det.detection.score,
      descriptor: det.descriptor,
    };
  });
}

export function matchDescriptor(
  probe: ArrayLike<number>,
  gallery: { name: string; descriptor: number[] }[],
  threshold = FACE_MATCH_THRESHOLD,
): { name: string; score: number } | null {
  let best: { name: string; score: number } | null = null;
  for (const entry of gallery) {
    const score = cosineSimilarity(probe, entry.descriptor);
    if (score < threshold) {
      continue;
    }
    if (!best || score > best.score) {
      best = { name: entry.name, score };
    }
  }
  return best;
}

export async function extractPrimaryDescriptor(
  input: HTMLVideoElement | HTMLCanvasElement,
): Promise<number[] | null> {
  const faces = await detectFaces(input);
  if (!faces.length) {
    return null;
  }
  faces.sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);
  return Array.from(faces[0]!.descriptor);
}
