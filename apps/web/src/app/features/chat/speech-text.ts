/** Text preparation for spoken answers (server TTS or browser voice). */

/** One TTS request. Synthesis time grows with text length; a 500-char blob took 12–15 s. */
export const TTS_CHUNK_CHARS = 160;
/** Manual Speak reads at most this much (≈6 requests of a 12/min bucket). */
export const TTS_SPEAK_MAX_CHARS = 1200;
/** Mid-stream soft flush for Thai / unpunctuated prose so Speak starts before `done`. */
export const STREAM_SPEAK_SOFT_CHARS = 120;

/**
 * End index into `pending` for a mid-stream TTS flush when there is no sentence
 * punctuation yet. Prefers Thai clause endings and spaces; returns 0 to wait.
 */
export function softSpeakEnd(pending: string, minChars = STREAM_SPEAK_SOFT_CHARS): number {
  if (pending.trimEnd().length < minChars) {
    return 0;
  }
  const limit = Math.min(pending.length, minChars + 48);
  const window = pending.slice(0, limit);
  let best = 0;
  for (const m of window.matchAll(/(?:ครับ|ค่ะ|นะครับ|นะคะ|เลย|แล้ว|ๆ)(?:\s+|$)/g)) {
    const end = (m.index ?? 0) + m[0].length;
    if (end >= minChars * 0.5) {
      best = end;
    }
  }
  if (best > 0) {
    return best;
  }
  const space = window.lastIndexOf(' ');
  if (space >= minChars * 0.5) {
    return space + 1;
  }
  return 0;
}

/** Markdown → what a voice should say: no heading marks, bullets, emphasis, code, or URLs. */
export function speakableText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(
      /\((?:Project|Skill|Person|Technology|โปรเจกต์|ทักษะ|โปรไฟล์|เทคโนโลยี)\s*[:：][^)]*\)/gi,
      ' ',
    )
    .replace(/\[\d+\]/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(\*|_)(.+?)\1/g, '$2')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/**
 * Sentence-sized pieces for TTS. Splits on sentence punctuation and line breaks, then on
 * whitespace for long runs (Thai has no sentence punctuation), and merges short pieces so
 * each request carries up to `maxChars`. Stops at `maxTotal` characters.
 */
export function speechChunks(
  text: string,
  maxChars = TTS_CHUNK_CHARS,
  maxTotal = TTS_SPEAK_MAX_CHARS,
): string[] {
  const pieces: string[] = [];
  for (const line of text.split('\n')) {
    for (const sentence of line.split(/(?<=[.!?。])\s+/)) {
      let rest = sentence.trim();
      while (rest.length > maxChars) {
        let cut = rest.lastIndexOf(' ', maxChars);
        if (cut < maxChars / 2) {
          cut = maxChars;
        }
        pieces.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) {
        pieces.push(rest);
      }
    }
  }
  const chunks: string[] = [];
  let current = '';
  for (const piece of pieces) {
    const joined = current ? `${current} ${piece}` : piece;
    if (joined.length > maxChars && current) {
      chunks.push(current);
      current = piece;
    } else {
      current = joined;
    }
  }
  if (current) {
    chunks.push(current);
  }
  const out: string[] = [];
  let total = 0;
  for (const chunk of chunks) {
    if (total + chunk.length > maxTotal) {
      break;
    }
    out.push(chunk);
    total += chunk.length;
  }
  return out;
}
