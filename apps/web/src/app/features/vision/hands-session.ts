/**
 * MediaPipe HandLandmarker session (main-thread). Self-host wasm at /mediapipe
 * and model at /models/hand_landmarker.task for COEP credentialless.
 */
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

import { VISION_CONFIG } from './vision.config';
import type { HandLandmark } from './hands-gestures';

export interface HandDetection {
  landmarks: HandLandmark[];
}

export class HandsSession {
  private landmarker: HandLandmarker | null = null;

  async init(): Promise<void> {
    await this.dispose();
    const vision = await FilesetResolver.forVisionTasks(VISION_CONFIG.mediapipeWasmPath);
    this.landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: VISION_CONFIG.handLandmarkerUrl,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: VISION_CONFIG.handsNumHands,
    });
  }

  detect(video: HTMLVideoElement, timestampMs: number): HandDetection[] {
    if (!this.landmarker || video.readyState < 2) {
      return [];
    }
    const result = this.landmarker.detectForVideo(video, timestampMs);
    const hands: HandDetection[] = [];
    for (const lm of result.landmarks ?? []) {
      hands.push({
        landmarks: lm.map((p) => ({ x: p.x, y: p.y, z: p.z })),
      });
    }
    return hands;
  }

  async dispose(): Promise<void> {
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
  }
}
