import {
  REVIEW_SECONDS,
  SILENCE_MS,
  TTS_PAUSE_AFTER_FAILURE_MS,
  nextReviewCountdown,
  shouldAutoAskAfterReview,
  shouldSkipTtsFetch,
  shouldStopOnSilence,
  ttsPausedUntilAfterFailure,
} from './voice-decision';

describe('shouldStopOnSilence', () => {
  it('requires speech, min duration, and silence window', () => {
    expect(
      shouldStopOnSilence({
        heardSpeech: true,
        longEnough: true,
        silenceElapsedMs: SILENCE_MS,
      }),
    ).toBe(true);
    expect(
      shouldStopOnSilence({
        heardSpeech: false,
        longEnough: true,
        silenceElapsedMs: SILENCE_MS,
      }),
    ).toBe(false);
    expect(
      shouldStopOnSilence({
        heardSpeech: true,
        longEnough: false,
        silenceElapsedMs: SILENCE_MS,
      }),
    ).toBe(false);
    expect(
      shouldStopOnSilence({
        heardSpeech: true,
        longEnough: true,
        silenceElapsedMs: SILENCE_MS - 1,
      }),
    ).toBe(false);
  });

  it('honors custom silenceMs', () => {
    expect(
      shouldStopOnSilence({
        heardSpeech: true,
        longEnough: true,
        silenceElapsedMs: 500,
        silenceMs: 500,
      }),
    ).toBe(true);
  });
});

describe('review countdown', () => {
  it('decrements by one', () => {
    expect(nextReviewCountdown(REVIEW_SECONDS)).toBe(1);
    expect(nextReviewCountdown(1)).toBe(0);
  });

  it('auto-asks at zero or below', () => {
    expect(shouldAutoAskAfterReview(0)).toBe(true);
    expect(shouldAutoAskAfterReview(-1)).toBe(true);
    expect(shouldAutoAskAfterReview(1)).toBe(false);
  });
});

describe('TTS pause helpers', () => {
  it('extends pause window after failure', () => {
    expect(ttsPausedUntilAfterFailure(1000, TTS_PAUSE_AFTER_FAILURE_MS)).toBe(1000 + TTS_PAUSE_AFTER_FAILURE_MS);
  });

  it('skips fetch while paused', () => {
    const until = ttsPausedUntilAfterFailure(1000);
    expect(shouldSkipTtsFetch(1000, until)).toBe(true);
    expect(shouldSkipTtsFetch(until, until)).toBe(false);
    expect(shouldSkipTtsFetch(until + 1, until)).toBe(false);
  });
});
