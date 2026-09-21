import { Injectable, signal } from '@angular/core';

import type { GestureLabel } from '../features/vision/hands-gestures';
import { VISION_CONFIG } from '../features/vision/vision.config';

const CHANNEL_NAME = 'ai-portfolio-gestures';

export interface GestureEvent {
  kind: GestureLabel;
  ts: number;
  dx?: number;
  dy?: number;
  /** Pinch distance ratio vs previous frame (<1 = closer). */
  scaleRatio?: number;
}

/** Cross-tab gesture fan-out from /vision Hands overlay (optional). */
@Injectable({ providedIn: 'root' })
export class GestureBridgeService {
  readonly lastGesture = signal<GestureEvent | null>(null);

  private channel: BroadcastChannel | null = null;

  constructor() {
    if (typeof BroadcastChannel === 'undefined') {
      return;
    }
    this.channel = new BroadcastChannel(CHANNEL_NAME);
    this.channel.onmessage = (event: MessageEvent<GestureEvent>) => {
      const payload = event.data;
      if (payload?.kind) {
        this.lastGesture.set(payload);
      }
    };
  }

  publish(
    kind: GestureLabel,
    extras?: { dx?: number; dy?: number; scaleRatio?: number },
  ): void {
    const payload: GestureEvent = {
      kind,
      ts: Date.now(),
      ...(extras?.dx != null ? { dx: extras.dx } : {}),
      ...(extras?.dy != null ? { dy: extras.dy } : {}),
      ...(extras?.scaleRatio != null ? { scaleRatio: extras.scaleRatio } : {}),
    };
    this.lastGesture.set(payload);
    if (VISION_CONFIG.gestureBridgeEnabled) {
      this.channel?.postMessage(payload);
    }
  }

  clear(): void {
    this.lastGesture.set(null);
  }
}
