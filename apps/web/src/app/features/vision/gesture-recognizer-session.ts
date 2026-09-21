/**
 * MediaPipe GestureRecognizer session (main-thread). Optional path when
 * `VISION_CONFIG.useGestureRecognizer` — returns canned labels + landmarks.
 */
import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';

import { VISION_CONFIG } from './vision.config';
import type { GestureLabel, HandLandmark } from './hands-gestures';
import { mapCannedGesture } from './hands-gestures';

export interface GestureRecognition {
  landmarks: HandLandmark[];
  canned: GestureLabel;
  score: number;
}

export class GestureRecognizerSession {
  private recognizer: GestureRecognizer | null = null;

  async init(): Promise<void> {
    await this.dispose();
    const vision = await FilesetResolver.forVisionTasks(VISION_CONFIG.mediapipeWasmPath);
    this.recognizer = await GestureRecognizer.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: VISION_CONFIG.gestureRecognizerUrl,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: VISION_CONFIG.handsNumHands,
    });
  }

  detect(video: HTMLVideoElement, timestampMs: number): GestureRecognition[] {
    if (!this.recognizer || video.readyState < 2) {
      return [];
    }
    const result = this.recognizer.recognizeForVideo(video, timestampMs);
    const out: GestureRecognition[] = [];
    const landmarkSets = result.landmarks ?? [];
    for (let i = 0; i < landmarkSets.length; i += 1) {
      const lm = landmarkSets[i]!;
      const gesture = result.gestures?.[i]?.[0];
      out.push({
        landmarks: lm.map((p) => ({ x: p.x, y: p.y, z: p.z })),
        canned: gesture ? mapCannedGesture(gesture.categoryName) : 'none',
        score: gesture?.score ?? 0,
      });
    }
    return out;
  }

  async dispose(): Promise<void> {
    if (this.recognizer) {
      this.recognizer.close();
      this.recognizer = null;
    }
  }
}
