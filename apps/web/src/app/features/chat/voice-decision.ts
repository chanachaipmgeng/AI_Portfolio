/** Silence after speech that ends a recording automatically. */
export const SILENCE_MS = 1400;
export const REVIEW_SECONDS = 2;
/** After a 429/503 from `/chat/tts`, speak with the browser voice for this long. */
export const TTS_PAUSE_AFTER_FAILURE_MS = 60_000;

export function shouldStopOnSilence(args: {
  heardSpeech: boolean;
  longEnough: boolean;
  silenceElapsedMs: number;
  silenceMs?: number;
}): boolean {
  const silenceMs = args.silenceMs ?? SILENCE_MS;
  return args.heardSpeech && args.longEnough && args.silenceElapsedMs >= silenceMs;
}

export function nextReviewCountdown(current: number): number {
  return current - 1;
}

export function shouldAutoAskAfterReview(left: number): boolean {
  return left <= 0;
}

export function ttsPausedUntilAfterFailure(nowMs: number, pauseMs: number = TTS_PAUSE_AFTER_FAILURE_MS): number {
  return nowMs + pauseMs;
}

export function shouldSkipTtsFetch(nowMs: number, pausedUntil: number): boolean {
  return nowMs < pausedUntil;
}
