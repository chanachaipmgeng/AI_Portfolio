/** Warm AudioContext + speechSynthesis while a user gesture is still active. */

export function unlockSpeechPlayback(
  existing?: AudioContext | null,
): AudioContext | null {
  let context = existing ?? null;
  if (typeof AudioContext !== 'undefined') {
    try {
      context = context ?? new AudioContext();
      void context.resume();
    } catch {
      /* ignore */
    }
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return context;
  }
  try {
    window.speechSynthesis.cancel();
    const warm = new SpeechSynthesisUtterance('');
    warm.volume = 0;
    window.speechSynthesis.speak(warm);
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
  return context;
}
