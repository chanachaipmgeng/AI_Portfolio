/**
 * Silero VAD (ONNX) for chat Voice — load on first mic use via onnxruntime-web.
 * Model I/O (v5): input [1, 576] (64 context + 512), state [2,1,128], sr → output, stateN.
 * Falls back to null when the model or ORT cannot load (caller uses RMS).
 */
import type { InferenceSession, Tensor } from 'onnxruntime-web';

type OrtModule = typeof import('onnxruntime-web');

const MODEL_URL = '/models/silero_vad.onnx';
const SAMPLE_RATE = 16_000;
const FRAME_SAMPLES = 512;
const CONTEXT_SAMPLES = 64;
const STATE_SIZE = 2 * 1 * 128;
const SPEECH_PROB = 0.5;

let loadPromise: Promise<SileroVad | null> | null = null;

export class SileroVad {
  private session: InferenceSession | null = null;
  private ort: OrtModule | null = null;
  private state = new Float32Array(STATE_SIZE);
  private context = new Float32Array(CONTEXT_SAMPLES);
  private pending: number[] = [];
  private busy = false;

  static ensure(): Promise<SileroVad | null> {
    if (!loadPromise) {
      loadPromise = SileroVad.create().catch(() => null);
    }
    return loadPromise;
  }

  private static async create(): Promise<SileroVad | null> {
    const vad = new SileroVad();
    const ok = await vad.init();
    return ok ? vad : null;
  }

  private async init(): Promise<boolean> {
    try {
      const ort = await import('onnxruntime-web/wasm');
      ort.env.wasm.wasmPaths = '/ort/';
      ort.env.wasm.numThreads = 1;
      const weights = await fetch(MODEL_URL).then(async (res) => {
        if (!res.ok) {
          throw new Error(`Silero HTTP ${res.status}`);
        }
        return new Uint8Array(await res.arrayBuffer());
      });
      this.ort = ort;
      this.session = await ort.InferenceSession.create(weights, {
        executionProviders: ['wasm'],
      });
      this.reset();
      return true;
    } catch {
      this.session = null;
      this.ort = null;
      return false;
    }
  }

  reset(): void {
    this.state.fill(0);
    this.context.fill(0);
    this.pending = [];
  }

  /**
   * Push PCM float32 samples at the AudioContext rate; returns latest speech probability
   * after each complete 512-sample @16 kHz frame (or null while buffering).
   */
  async pushPcm(samples: Float32Array, sourceSampleRate: number): Promise<number | null> {
    if (!this.session || !this.ort || this.busy) {
      return null;
    }
    const down = downsampleTo16k(samples, sourceSampleRate);
    for (let i = 0; i < down.length; i += 1) {
      this.pending.push(down[i]!);
    }
    let last: number | null = null;
    while (this.pending.length >= FRAME_SAMPLES) {
      const frame = new Float32Array(FRAME_SAMPLES);
      for (let i = 0; i < FRAME_SAMPLES; i += 1) {
        frame[i] = this.pending.shift()!;
      }
      last = await this.inferFrame(frame);
    }
    return last;
  }

  private async inferFrame(frame: Float32Array): Promise<number> {
    if (!this.session || !this.ort) {
      return 0;
    }
    this.busy = true;
    try {
      const input = new Float32Array(CONTEXT_SAMPLES + FRAME_SAMPLES);
      input.set(this.context, 0);
      input.set(frame, CONTEXT_SAMPLES);
      const feeds: Record<string, Tensor> = {
        input: new this.ort.Tensor('float32', input, [1, input.length]),
        state: new this.ort.Tensor('float32', this.state, [2, 1, 128]),
        sr: new this.ort.Tensor('int64', BigInt64Array.from([BigInt(SAMPLE_RATE)]), [1]),
      };
      const out = await this.session.run(feeds);
      const stateN = out['stateN'] ?? out['state'];
      if (stateN?.data) {
        this.state = Float32Array.from(stateN.data as ArrayLike<number>);
      }
      this.context.set(input.subarray(input.length - CONTEXT_SAMPLES));
      const raw = out['output']?.data;
      const prob = raw && raw.length ? Number(raw[0]) : 0;
      return Number.isFinite(prob) ? prob : 0;
    } catch {
      return 0;
    } finally {
      this.busy = false;
    }
  }
}

export function isSpeechProb(prob: number): boolean {
  return prob >= SPEECH_PROB;
}

/** Linear resample mono float PCM to 16 kHz. */
function downsampleTo16k(input: Float32Array, sampleRate: number): Float32Array {
  if (sampleRate === SAMPLE_RATE) {
    return input;
  }
  if (sampleRate <= 0 || input.length === 0) {
    return new Float32Array(0);
  }
  const ratio = sampleRate / SAMPLE_RATE;
  const outLen = Math.floor(input.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const src = i * ratio;
    const i0 = Math.floor(src);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const t = src - i0;
    out[i] = (input[i0]! * (1 - t) + input[i1]! * t) as number;
  }
  return out;
}
