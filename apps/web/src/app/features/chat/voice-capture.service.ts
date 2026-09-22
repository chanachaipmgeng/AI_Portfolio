import { Injectable, effect, inject, signal, untracked } from '@angular/core';

import { ChatSessionService } from '../../core/chat-session.service';
import { LocaleService } from '../../core/locale.service';
import { preferReducedMotion } from '../../shared/motion';
import { SileroVad, isSpeechProb } from './silero-vad';
import {
  REVIEW_SECONDS,
  SILENCE_MS,
  nextReviewCountdown,
  shouldAutoAskAfterReview,
  shouldStopOnSilence,
} from './voice-decision';

type MicState = 'idle' | 'listening' | 'transcribing' | 'unsupported' | 'denied';
/** Server MediaRecorder STT (Gemini/Whisper) vs browser Web Speech. */
export type SttEngine = 'server' | 'webspeech' | 'none';

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

const VOICE_AUTOSEND_KEY = 'ai_portfolio_voice_autosend';
/** Hard cap so a forgotten mic never hits the 4 MB upload limit. */
export const MAX_RECORD_SECONDS = 45;
const MIN_RECORD_MS = 1200;
/** Time-domain RMS thresholds (0..1) — fallback when Silero VAD is unavailable. */
const SPEECH_RMS = 0.045;
const SILENCE_RMS = 0.02;
/** Upload + transcription of a ≤45 s clip. */
const STT_FETCH_TIMEOUT_MS = 45_000;

function createSpeechRecognition(): SpeechRecognitionLike | null {
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

function peakAbs(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const v = Math.abs(samples[i]!);
    if (v > peak) {
      peak = v;
    }
  }
  return peak;
}

@Injectable()
export class VoiceCaptureService {
  private readonly locale = inject(LocaleService);
  private readonly session = inject(ChatSessionService);

  readonly micState = signal<MicState>('idle');
  readonly sttEngine = signal<SttEngine>('none');
  readonly autoSend = signal(readStored(VOICE_AUTOSEND_KEY) !== 'off');
  readonly recordSeconds = signal(0);
  /** Seconds left before a transcript is sent; null when not counting. */
  readonly reviewCountdown = signal<number | null>(null);
  /** True from transcribe start until the voice-initiated answer finishes. */
  readonly voiceFlow = signal(false);
  readonly voiceRetryAvailable = signal(false);
  readonly micLevel = signal(0);
  readonly waveBars = signal<number[]>(Array.from({ length: 24 }, () => 0.2));
  /** Incremented when the composer should receive focus after a non-autosend transcript. */
  readonly focusComposerRequest = signal(0);

  private recognition: SpeechRecognitionLike | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private waveFrame = 0;
  private vadTimer: ReturnType<typeof setInterval> | null = null;
  private clockTimer: ReturnType<typeof setInterval> | null = null;
  private reviewTimer: ReturnType<typeof setInterval> | null = null;
  private recordStartedAt = 0;
  private lastSpeechAt = 0;
  private heardSpeech = false;
  private recordChunks: BlobPart[] = [];
  private lastVoiceBlob: Blob | null = null;
  private baseQuestionBeforeListen = '';
  private sttMaxBytes = 4 * 1024 * 1024;
  /** When true, Web Speech onend must not auto-Ask (abort / Ask already started). */
  private suppressVoiceAutoAsk = false;
  private silero: SileroVad | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private monitorSource: MediaStreamAudioSourceNode | null = null;

  constructor() {
    void this.resolveSttEngine();
    effect(() => {
      if (!this.session.streaming()) {
        untracked(() => this.voiceFlow.set(false));
      }
    });
  }

  destroy(): void {
    this.stopListening(true);
    this.cancelReview();
  }

  /** Call before a manual Ask from the composer (clears voice auto-ask paths). */
  prepareForManualAsk(): void {
    this.suppressVoiceAutoAsk = true;
    this.cancelReview();
    this.stopListening(true);
    this.voiceRetryAvailable.set(false);
  }

  onQuestionTyped(): void {
    this.cancelReview();
  }

  toggleVoice(): void {
    if (this.session.streaming() || this.micState() === 'unsupported' || this.micState() === 'transcribing') {
      return;
    }
    if (this.micState() === 'listening') {
      this.stopListening(false);
      return;
    }
    void this.startListening();
  }

  toggleAutoSend(): void {
    const next = !this.autoSend();
    this.autoSend.set(next);
    writeStored(VOICE_AUTOSEND_KEY, next ? 'on' : 'off');
    if (!next) {
      this.cancelReview();
    }
  }

  cancelReview(): void {
    if (this.reviewTimer) {
      clearInterval(this.reviewTimer);
      this.reviewTimer = null;
    }
    if (this.reviewCountdown() !== null) {
      this.reviewCountdown.set(null);
    }
  }

  retryVoice(): void {
    const blob = this.lastVoiceBlob;
    if (!blob || this.micState() !== 'idle' || this.session.streaming()) {
      return;
    }
    this.session.error.set(null);
    void this.transcribeBlob(blob);
  }

  private async resolveSttEngine(): Promise<void> {
    try {
      const res = await fetch('/api/v1/chat/stt');
      if (res.ok) {
        const body = (await res.json()) as { available?: boolean; maxBytes?: number };
        if (
          body.available &&
          typeof MediaRecorder !== 'undefined' &&
          typeof navigator.mediaDevices?.getUserMedia === 'function'
        ) {
          this.sttEngine.set('server');
          if (typeof body.maxBytes === 'number' && body.maxBytes > 0) {
            this.sttMaxBytes = body.maxBytes;
          }
          this.micState.set('idle');
          return;
        }
      }
    } catch {
      /* fall through to Web Speech */
    }
    if (createSpeechRecognition()) {
      this.sttEngine.set('webspeech');
      this.micState.set('idle');
      return;
    }
    this.sttEngine.set('none');
    this.micState.set('unsupported');
  }

  /** STT locale follows the UI language switcher (EN/TH). */
  private sttLocale(): 'en' | 'th' {
    return this.locale.locale();
  }

  private clearStockQuestionForVoice(): void {
    const current = this.session.question().trim();
    const enDefault = this.locale.tIn('en', 'chat.defaultQuestion');
    const thDefault = this.locale.tIn('th', 'chat.defaultQuestion');
    if (!current || current === enDefault || current === thDefault) {
      this.session.question.set('');
      this.baseQuestionBeforeListen = '';
    } else {
      this.baseQuestionBeforeListen = current;
    }
  }

  private async startListening(): Promise<void> {
    this.session.error.set(null);
    this.cancelReview();
    this.voiceRetryAvailable.set(false);
    if (this.sttEngine() === 'server') {
      await this.startServerRecording();
      return;
    }
    this.startWebSpeechListening();
  }

  private async startServerRecording(): Promise<void> {
    this.stopListening(true);
    this.clearStockQuestionForVoice();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch {
      this.micState.set('denied');
      this.session.error.set(this.locale.t('chat.micDenied'));
      return;
    }
    try {
      this.mediaStream = stream;
      this.recordChunks = [];
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      this.mediaRecorder = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          this.recordChunks.push(ev.data);
        }
      };
      recorder.onerror = () => {
        this.session.error.set(this.locale.t('chat.voiceFailed'));
        this.stopMediaTracks();
        this.stopClocks();
        this.micState.set('idle');
      };
      recorder.onstop = () => {
        void this.finishServerRecording(recorder.mimeType || 'audio/webm');
      };
      recorder.start(250);
      this.micState.set('listening');
      this.silero = await SileroVad.ensure();
      this.silero?.reset();
      this.startAudioMonitor(stream);
      this.startClocks();
    } catch {
      this.mediaRecorder = null;
      this.stopMediaTracks();
      this.stopClocks();
      this.micState.set('idle');
      this.session.error.set(this.locale.t('chat.voiceFailed'));
    }
  }

  private async finishServerRecording(mimeType: string): Promise<void> {
    this.stopMediaTracks();
    this.stopClocks();
    const blob = new Blob(this.recordChunks, { type: mimeType || 'audio/webm' });
    this.recordChunks = [];
    this.mediaRecorder = null;
    if (!blob.size) {
      this.micState.set('idle');
      this.session.error.set(this.locale.t('chat.voiceFailed'));
      return;
    }
    if (blob.size > this.sttMaxBytes) {
      this.micState.set('idle');
      this.session.error.set(this.locale.t('chat.audioTooLarge'));
      return;
    }
    this.lastVoiceBlob = blob;
    await this.transcribeBlob(blob);
  }

  private async transcribeBlob(blob: Blob): Promise<void> {
    this.micState.set('transcribing');
    this.voiceFlow.set(true);
    this.voiceRetryAvailable.set(false);
    try {
      const form = new FormData();
      const ext = blob.type.includes('wav') ? 'wav' : 'webm';
      form.append('file', blob, `voice.${ext}`);
      form.append('locale', this.sttLocale());
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), STT_FETCH_TIMEOUT_MS);
      let res: Response;
      try {
        res = await fetch('/api/v1/chat/transcribe', {
          method: 'POST',
          body: form,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      if (res.status === 429) {
        this.session.rateLimited.set(true);
        this.session.error.set(this.locale.t('chat.sttRateLimit'));
        this.failVoice(true);
        return;
      }
      if (res.status === 503) {
        this.sttEngine.set(createSpeechRecognition() ? 'webspeech' : 'none');
        this.session.error.set(this.locale.t('chat.sttUnavailable'));
        this.voiceFlow.set(false);
        this.micState.set(this.sttEngine() === 'none' ? 'unsupported' : 'idle');
        return;
      }
      if (!res.ok) {
        this.session.error.set(this.locale.t('chat.voiceFailed'));
        this.failVoice(true);
        return;
      }
      const body = (await res.json()) as { text?: string };
      const spoken = (body.text || '').trim();
      if (!spoken) {
        this.session.error.set(this.locale.t('chat.voiceEmpty'));
        this.failVoice(false);
        return;
      }
      this.acceptTranscript(spoken);
    } catch {
      this.session.error.set(this.locale.t('chat.voiceFailed'));
      this.failVoice(true);
    }
  }

  private failVoice(retryable: boolean): void {
    this.micState.set('idle');
    this.voiceFlow.set(false);
    this.voiceRetryAvailable.set(retryable && !!this.lastVoiceBlob);
  }

  /** Fill the box, then either count down to Ask or hand over for review. */
  private acceptTranscript(spoken: string): void {
    const merged = [this.baseQuestionBeforeListen, spoken].filter(Boolean).join(' ').trim();
    this.session.question.set(merged || spoken);
    this.micState.set('idle');
    this.session.error.set(null);
    if (!this.autoSend()) {
      this.voiceFlow.set(false);
      this.focusComposerRequest.update((n) => n + 1);
      return;
    }
    this.cancelReview();
    this.reviewCountdown.set(REVIEW_SECONDS);
    this.reviewTimer = setInterval(() => {
      const left = nextReviewCountdown(this.reviewCountdown() ?? 1);
      if (shouldAutoAskAfterReview(left)) {
        this.cancelReview();
        if (!this.session.streaming()) {
          void this.session.ask();
        }
        return;
      }
      this.reviewCountdown.set(left);
    }, 1000);
  }

  private startWebSpeechListening(): void {
    const recognition = createSpeechRecognition();
    if (!recognition) {
      this.micState.set('unsupported');
      return;
    }

    this.suppressVoiceAutoAsk = false;
    this.stopListening(true);
    this.recognition = recognition;
    this.clearStockQuestionForVoice();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = this.sttLocale() === 'th' ? 'th-TH' : 'en-US';

    recognition.onresult = (event) => {
      let interim = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0]?.transcript ?? '';
        if (event.results[i].isFinal) {
          finalText += piece;
        } else {
          interim += piece;
        }
      }
      const spoken = (finalText || interim).trim();
      const merged = [this.baseQuestionBeforeListen, spoken].filter(Boolean).join(' ').trim();
      this.session.question.set(merged || spoken);
    };

    recognition.onerror = (event) => {
      this.suppressVoiceAutoAsk = true;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.micState.set('denied');
        this.session.error.set(this.locale.t('chat.micDenied'));
      } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
        this.session.error.set(this.locale.t('chat.voiceFailed'));
      }
      this.micState.set(this.micState() === 'denied' ? 'denied' : 'idle');
      this.recognition = null;
      this.stopClocks();
    };

    recognition.onend = () => {
      this.stopClocks();
      if (this.micState() === 'listening') {
        this.micState.set('idle');
      }
      this.recognition = null;
      if (this.suppressVoiceAutoAsk) {
        return;
      }
      const q = this.session.question().trim();
      if (q && !this.session.streaming()) {
        this.voiceFlow.set(true);
        this.acceptTranscript('');
      }
    };

    try {
      recognition.start();
      this.micState.set('listening');
      this.startCssWave();
      this.startClocks();
      this.session.error.set(null);
    } catch {
      this.micState.set('unsupported');
      this.recognition = null;
    }
  }

  stopListening(abort: boolean): void {
    this.stopWave();
    this.stopClocks();
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        if (abort) {
          this.mediaRecorder.onstop = null;
          this.mediaRecorder.stop();
          this.stopMediaTracks();
          this.recordChunks = [];
          this.mediaRecorder = null;
          if (this.micState() === 'listening' || this.micState() === 'transcribing') {
            this.micState.set('idle');
          }
        } else {
          this.mediaRecorder.stop();
        }
      } catch {
        this.stopMediaTracks();
        this.mediaRecorder = null;
        this.micState.set('idle');
      }
      return;
    }

    const recognition = this.recognition;
    if (!recognition) {
      if (this.micState() === 'listening') {
        this.micState.set('idle');
      }
      return;
    }
    if (abort) {
      this.suppressVoiceAutoAsk = true;
    }
    try {
      if (abort) {
        recognition.abort();
      } else {
        recognition.stop();
      }
    } catch {
      /* ignore */
    }
    this.recognition = null;
    if (this.micState() === 'listening') {
      this.micState.set('idle');
    }
  }

  /** Shared Silero instance (recording + barge-in). */
  async ensureSilero(): Promise<SileroVad | null> {
    if (!this.silero) {
      this.silero = await SileroVad.ensure();
    }
    return this.silero;
  }

  resetSilero(): void {
    this.silero?.reset();
  }

  private stopMediaTracks(): void {
    this.stopWave();
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
  }

  private startClocks(): void {
    this.stopClocks();
    this.recordStartedAt = performance.now();
    this.recordSeconds.set(0);
    this.clockTimer = setInterval(() => {
      const elapsed = Math.floor((performance.now() - this.recordStartedAt) / 1000);
      this.recordSeconds.set(Math.min(elapsed, MAX_RECORD_SECONDS));
      if (elapsed >= MAX_RECORD_SECONDS && this.micState() === 'listening') {
        this.stopListening(false);
      }
    }, 250);
  }

  private stopClocks(): void {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
  }

  private startAudioMonitor(stream: MediaStream): void {
    this.stopWave();
    if (typeof AudioContext === 'undefined') {
      this.waveBars.set(Array.from({ length: 24 }, () => 0.35));
      return;
    }
    try {
      const context = new AudioContext();
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      this.audioContext = context;
      this.monitorSource = source;

      const waveData = new Uint8Array(analyser.frequencyBinCount);
      const timeData = new Uint8Array(analyser.fftSize);
      this.heardSpeech = false;
      this.lastSpeechAt = performance.now();

      if (this.silero) {
        const processor = context.createScriptProcessor(4096, 1, 1);
        const mute = context.createGain();
        mute.gain.value = 0;
        source.connect(processor);
        processor.connect(mute);
        mute.connect(context.destination);
        this.scriptNode = processor;
        processor.onaudioprocess = (ev) => {
          if (this.micState() !== 'listening' || !this.silero) {
            return;
          }
          const input = ev.inputBuffer.getChannelData(0);
          const copy = new Float32Array(input.length);
          copy.set(input);
          const peak = peakAbs(copy);
          this.micLevel.set(Math.min(1, peak * 3));
          void this.silero.pushPcm(copy, context.sampleRate).then((prob) => {
            if (prob == null || this.micState() !== 'listening') {
              return;
            }
            const now = performance.now();
            if (isSpeechProb(prob)) {
              this.heardSpeech = true;
              this.lastSpeechAt = now;
            }
            const longEnough = now - this.recordStartedAt >= MIN_RECORD_MS;
            const silenceElapsedMs = now - this.lastSpeechAt;
            if (
              shouldStopOnSilence({
                heardSpeech: this.heardSpeech,
                longEnough,
                silenceElapsedMs,
                silenceMs: SILENCE_MS,
              })
            ) {
              this.stopListening(false);
            }
          });
        };
      } else {
        this.vadTimer = setInterval(() => {
          analyser.getByteTimeDomainData(timeData);
          let sum = 0;
          for (let i = 0; i < timeData.length; i += 1) {
            const v = (timeData[i]! - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / timeData.length);
          this.micLevel.set(Math.min(1, rms * 4));
          const now = performance.now();
          if (rms >= SPEECH_RMS) {
            this.heardSpeech = true;
            this.lastSpeechAt = now;
          } else if (rms > SILENCE_RMS) {
            this.lastSpeechAt = now;
          }
          const longEnough = now - this.recordStartedAt >= MIN_RECORD_MS;
          const silenceElapsedMs = now - this.lastSpeechAt;
          if (
            shouldStopOnSilence({
              heardSpeech: this.heardSpeech,
              longEnough,
              silenceElapsedMs,
              silenceMs: SILENCE_MS,
            }) &&
            this.micState() === 'listening'
          ) {
            this.stopListening(false);
          }
        }, 100);
      }

      if (preferReducedMotion()) {
        this.waveBars.set(Array.from({ length: 24 }, () => 0.35));
        return;
      }
      const tick = (): void => {
        analyser.getByteFrequencyData(waveData);
        const step = Math.max(1, Math.floor(waveData.length / 24));
        this.waveBars.set(Array.from({ length: 24 }, (_, index) => (waveData[index * step] ?? 0) / 255));
        this.waveFrame = requestAnimationFrame(tick);
      };
      this.waveFrame = requestAnimationFrame(tick);
    } catch {
      this.startCssWave();
    }
  }

  private startCssWave(): void {
    this.stopWave();
    if (preferReducedMotion()) {
      this.waveBars.set(Array.from({ length: 24 }, () => 0.35));
      return;
    }
    const tick = (time: number): void => {
      this.waveBars.set(
        Array.from({ length: 24 }, (_, index) => 0.2 + 0.55 * Math.abs(Math.sin(time / 180 + index / 3))),
      );
      this.waveFrame = requestAnimationFrame(tick);
    };
    this.waveFrame = requestAnimationFrame(tick);
  }

  private stopWave(): void {
    if (this.waveFrame) {
      cancelAnimationFrame(this.waveFrame);
      this.waveFrame = 0;
    }
    if (this.vadTimer) {
      clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    if (this.scriptNode) {
      try {
        this.scriptNode.disconnect();
      } catch {
        /* already disconnected */
      }
      this.scriptNode.onaudioprocess = null;
      this.scriptNode = null;
    }
    if (this.monitorSource) {
      try {
        this.monitorSource.disconnect();
      } catch {
        /* already disconnected */
      }
      this.monitorSource = null;
    }
    void this.audioContext?.close().catch(() => undefined);
    this.audioContext = null;
    this.micLevel.set(0);
    this.waveBars.set(Array.from({ length: 24 }, () => 0.2));
  }
}
