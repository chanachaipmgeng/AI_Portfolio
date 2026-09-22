import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';

import { ChatMessage, ChatSessionService } from '../../core/chat-session.service';
import { GestureBridgeService } from '../../core/gesture-bridge.service';
import { LocaleService } from '../../core/locale.service';
import { preferReducedMotion } from '../../shared/motion';
import { TTS_CHUNK_CHARS, softSpeakEnd, speakableText, speechChunks } from './speech-text';
import { VoiceCaptureService } from './voice-capture.service';
import { TTS_PAUSE_AFTER_FAILURE_MS, shouldSkipTtsFetch, ttsPausedUntilAfterFailure } from './voice-decision';

const TTS_VOICE_KEY = 'ai_portfolio_tts_voice';
const GESTURE_CONTROL_KEY = 'ai_portfolio_gesture_control';
/** Barge-in: ignore mic for this long after Speak starts (speaker echo). */
const BARGE_IN_GRACE_MS = 800;
/** Barge-in needs consecutive high-prob frames before interrupting. */
const BARGE_IN_SPEECH_FRAMES = 3;
const BARGE_IN_PROB = 0.7;
/** Brief gap between spoken sentences so playback does not feel clipped. */
const SPEECH_CHUNK_GAP_MS = 220;
/** Browser fallback: Windows Thai voices especially rush at 1.0. */
const BROWSER_SPEECH_RATE = 0.88;
/** Server TTS for one sentence takes 1–5 s; past this the browser voice is the better wait. */
const TTS_FETCH_TIMEOUT_MS = 10_000;
/** One `/chat/tts` at a time was too strict for sentence overlap — allow two. */
const TTS_MAX_INFLIGHT = 2;
/** Time-domain RMS thresholds — barge-in fallback when Silero is unavailable. */
const SPEECH_RMS = 0.045;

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

@Injectable()
export class SpeakControllerService {
  private readonly locale = inject(LocaleService);
  private readonly session = inject(ChatSessionService);
  private readonly voice = inject(VoiceCaptureService);
  private readonly gestureBridge = inject(GestureBridgeService);

  readonly ttsVoices = signal<Array<{ id: string; label: string }>>([]);
  readonly ttsVoiceId = signal(readStored(TTS_VOICE_KEY) || '');
  readonly ttsProviders = signal<string[]>([]);
  readonly gestureControl = signal(readStored(GESTURE_CONTROL_KEY) === 'on');
  readonly speakingId = signal<string | null>(null);
  readonly speakingText = signal('');
  readonly speakLevel = signal(0);
  readonly speakingMessage = computed(() => {
    const id = this.speakingId();
    if (!id) return null;
    return this.session.messages().find((m) => m.id === id) ?? null;
  });
  readonly ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  private playbackContext: AudioContext | null = null;
  private playbackSource: AudioBufferSourceNode | null = null;
  private readonly ttsFetches = new Set<AbortController>();
  private readonly ttsWaiters: Array<() => void> = [];
  private ttsPausedUntil = 0;
  private ttsStickyProvider: 'gemini' | 'elevenlabs' | null = null;
  private ttsStickyLock: Promise<void> = Promise.resolve();
  private browserVoice: SpeechSynthesisVoice | null = null;
  private browserVoiceLang: string | null = null;
  private speakFrame = 0;
  private speakGen = 0;
  private speakChain: Promise<void> = Promise.resolve();
  private spokenMessageId: string | null = null;
  private spokenChars = 0;
  private bargeStream: MediaStream | null = null;
  private bargeContext: AudioContext | null = null;
  private bargeScript: ScriptProcessorNode | null = null;
  private bargeStartedAt = 0;
  private bargeSpeechFrames = 0;
  private bargeActive = false;
  private localeSpeechBound = false;
  private lastGestureTs = 0;

  constructor() {
    void this.loadTtsVoices();
    effect(() => {
      const open = !!this.speakingId();
      if (typeof document === 'undefined') {
        return;
      }
      document.documentElement.classList.toggle('speak-stage-open', open);
      untracked(() => {
        if (open) {
          void this.startBargeIn();
        } else {
          this.stopBargeIn();
        }
      });
    });
    effect(() => {
      if (preferReducedMotion() || !this.session.speakNextAnswer()) {
        return;
      }
      const messages = this.session.messages();
      const last = messages.at(-1);
      if (!last || last.role !== 'assistant' || !last.id) {
        return;
      }
      this.session.streaming();
      untracked(() => this.consumeSentences(last));
    });
    effect(() => {
      const loc = this.locale.locale();
      if (this.localeSpeechBound) {
        this.stopSpeaking();
        this.browserVoice = null;
        this.browserVoiceLang = null;
      } else {
        this.localeSpeechBound = true;
      }
      void loc;
    });
    effect(() => {
      if (!this.gestureControl()) {
        return;
      }
      const event = this.gestureBridge.lastGesture();
      if (!event || event.ts === this.lastGestureTs) {
        return;
      }
      this.lastGestureTs = event.ts;
      untracked(() => {
        const kind = event.kind;
        if (kind === 'pinch' || kind === 'closed_fist') {
          this.stopSpeaking();
        } else if (kind === 'palm' || kind === 'open_palm') {
          this.stopSpeaking();
          this.session.stopStreaming();
        }
      });
    });
  }

  destroy(): void {
    this.stopSpeaking();
    this.stopBargeIn();
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('speak-stage-open');
    }
  }

  onTtsVoiceChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.ttsVoiceId.set(value);
    writeStored(TTS_VOICE_KEY, value);
  }

  toggleGestureControl(): void {
    const next = !this.gestureControl();
    this.gestureControl.set(next);
    writeStored(GESTURE_CONTROL_KEY, next ? 'on' : 'off');
  }

  toggleSpeak(message: ChatMessage): void {
    if (!message.id || !message.text.trim()) {
      return;
    }
    if (this.speakingId() === message.id) {
      this.stopSpeaking();
      return;
    }
    this.stopSpeaking();
    if (preferReducedMotion()) {
      return;
    }
    const id = message.id;
    const chunks = speechChunks(speakableText(message.text));
    if (!chunks.length) {
      return;
    }
    this.speakingId.set(id);
    const gen = this.speakGen;
    const prefetched = chunks.map((chunk) => ({ chunk, buffer: this.fetchTtsBuffer(chunk, gen) }));
    this.speakChain = this.speakChain.then(async () => {
      for (const { chunk, buffer } of prefetched) {
        if (gen !== this.speakGen) {
          return;
        }
        this.speakingText.set(chunk);
        const decoded = await buffer;
        if (gen !== this.speakGen) {
          return;
        }
        if (decoded) {
          await this.playBuffer(decoded, id, gen, true);
        } else {
          await this.speakWithBrowser(chunk, id, true);
        }
      }
      if (gen === this.speakGen && this.speakingId() === id) {
        this.speakingId.set(null);
        this.speakLevel.set(0);
        this.speakingText.set('');
      }
    });
  }

  stopSpeaking(): void {
    this.speakGen += 1;
    this.speakChain = Promise.resolve();
    this.ttsStickyProvider = null;
    this.ttsStickyLock = Promise.resolve();
    this.session.clearSpeakNext();
    for (const controller of this.ttsFetches) {
      controller.abort();
    }
    this.ttsFetches.clear();
    if (this.speakFrame) {
      cancelAnimationFrame(this.speakFrame);
      this.speakFrame = 0;
    }
    try {
      this.playbackSource?.stop();
    } catch {
      /* already stopped */
    }
    this.playbackSource = null;
    if (this.ttsSupported) {
      window.speechSynthesis.cancel();
    }
    this.speakLevel.set(0);
    this.speakingId.set(null);
    this.speakingText.set('');
    this.stopBargeIn();
  }

  private async loadTtsVoices(): Promise<void> {
    try {
      const res = await fetch('/api/v1/chat/tts');
      if (!res.ok) {
        return;
      }
      const data = (await res.json()) as {
        providers?: string[];
        voices?: Array<{ id: string; label: string }>;
        defaultVoiceId?: string | null;
      };
      this.ttsProviders.set(data.providers ?? []);
      this.ttsVoices.set(data.voices ?? []);
      if (!this.ttsVoiceId() && data.defaultVoiceId) {
        this.ttsVoiceId.set(data.defaultVoiceId);
      }
    } catch {
      /* optional — Gemini-only deploys have an empty voice list */
    }
  }

  private consumeSentences(message: ChatMessage): void {
    if (!message.id || !this.session.speakNextAnswer()) {
      return;
    }
    if (message.id !== this.spokenMessageId) {
      this.spokenMessageId = message.id;
      this.spokenChars = 0;
      this.ttsStickyProvider = null;
      this.ttsStickyLock = Promise.resolve();
    }
    const pending = message.text.slice(this.spokenChars);
    const marks = [...pending.matchAll(/[.!?。](?:\s|$)|\n/g)];
    let end = 0;
    if (message.done && pending.trim()) {
      end = pending.length;
    } else if (marks.length) {
      const last = marks[marks.length - 1];
      end = (last.index ?? 0) + last[0].length;
    } else {
      end = softSpeakEnd(pending);
    }
    if (end <= 0) {
      return;
    }
    const raw = pending.slice(0, end);
    const spoken = speakableText(raw);
    if (spoken.length < 8) {
      this.spokenChars += end;
      return;
    }
    this.spokenChars += end;
    const id = message.id;
    if (!this.speakingId()) {
      this.speakingId.set(id);
    }
    for (const chunk of speechChunks(spoken, TTS_CHUNK_CHARS, Number.POSITIVE_INFINITY)) {
      this.enqueueSpeech(chunk, id);
    }
    this.scheduleSpeakIdleClear(this.speakGen, id);
  }

  private scheduleSpeakIdleClear(gen: number, messageId: string): void {
    const chain = this.speakChain;
    void chain.then(() => {
      queueMicrotask(() => {
        if (this.speakChain === chain && gen === this.speakGen && this.speakingId() === messageId) {
          this.speakingId.set(null);
          this.speakLevel.set(0);
          this.speakingText.set('');
          this.session.clearSpeakNext();
        }
      });
    });
  }

  private enqueueSpeech(chunk: string, messageId: string): void {
    const gen = this.speakGen;
    const prefetch = this.fetchTtsBuffer(chunk, gen);
    this.speakChain = this.speakChain.then(async () => {
      if (gen !== this.speakGen) {
        return;
      }
      this.speakingId.set(messageId);
      this.speakingText.set(chunk);
      const buffer = await prefetch;
      if (gen !== this.speakGen) {
        return;
      }
      if (buffer) {
        await this.playBuffer(buffer, messageId, gen, true);
      } else if (this.speakingId() === messageId) {
        await this.speakWithBrowser(chunk, messageId, true);
      }
      if (gen === this.speakGen) {
        await new Promise<void>((resolve) => setTimeout(resolve, SPEECH_CHUNK_GAP_MS));
      }
    });
  }

  private async fetchTtsBuffer(text: string, gen: number): Promise<AudioBuffer | null> {
    const trimmed = text.trim().slice(0, 500);
    const now = Date.now();
    if (!trimmed || typeof AudioContext === 'undefined' || shouldSkipTtsFetch(now, this.ttsPausedUntil)) {
      return null;
    }
    if (this.ttsFetches.size >= TTS_MAX_INFLIGHT) {
      await new Promise<void>((resolve) => this.ttsWaiters.push(resolve));
    }
    if (gen !== this.speakGen || shouldSkipTtsFetch(Date.now(), this.ttsPausedUntil)) {
      this.releaseTtsSlot();
      return null;
    }

    let releaseSticky = (): void => undefined;
    if (!this.ttsStickyProvider) {
      const prior = this.ttsStickyLock;
      this.ttsStickyLock = new Promise<void>((resolve) => {
        releaseSticky = resolve;
      });
      await prior;
      if (gen !== this.speakGen || shouldSkipTtsFetch(Date.now(), this.ttsPausedUntil)) {
        releaseSticky();
        this.releaseTtsSlot();
        return null;
      }
    }

    const controller = new AbortController();
    this.ttsFetches.add(controller);
    const timer = setTimeout(() => controller.abort(), TTS_FETCH_TIMEOUT_MS);
    try {
      const voiceId = this.ttsVoiceId().trim();
      const body: Record<string, string> = {
        text: trimmed,
        locale: this.locale.locale(),
      };
      if (voiceId) {
        body['voiceId'] = voiceId;
      }
      if (this.ttsStickyProvider) {
        body['provider'] = this.ttsStickyProvider;
      }
      const response = await fetch('/api/v1/chat/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (response.status === 429 || response.status === 503) {
        this.ttsPausedUntil = ttsPausedUntilAfterFailure(Date.now(), TTS_PAUSE_AFTER_FAILURE_MS);
        return null;
      }
      if (!response.ok || gen !== this.speakGen) {
        return null;
      }
      const used = (response.headers.get('X-TTS-Provider') || '').toLowerCase();
      if (used === 'gemini' || used === 'elevenlabs') {
        this.ttsStickyProvider = used;
      }
      const bytes = await response.arrayBuffer();
      if (gen !== this.speakGen) {
        return null;
      }
      const context = this.playbackContext ?? new AudioContext();
      this.playbackContext = context;
      return await context.decodeAudioData(bytes.slice(0));
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      this.ttsFetches.delete(controller);
      this.releaseTtsSlot();
      releaseSticky();
    }
  }

  private releaseTtsSlot(): void {
    this.ttsWaiters.shift()?.();
  }

  private async playBuffer(
    buffer: AudioBuffer,
    messageId: string,
    gen: number,
    keepSpeaking = false,
  ): Promise<boolean> {
    const context = this.playbackContext;
    if (!context || gen !== this.speakGen) {
      return false;
    }
    try {
      if (context.state === 'suspended') {
        await context.resume();
      }
      if (gen !== this.speakGen) {
        return false;
      }
      const source = context.createBufferSource();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      source.buffer = buffer;
      source.connect(analyser);
      analyser.connect(context.destination);
      this.playbackSource = source;
      this.speakingId.set(messageId);
      const bins = new Uint8Array(analyser.frequencyBinCount);
      const tick = (): void => {
        if (gen !== this.speakGen) {
          return;
        }
        analyser.getByteFrequencyData(bins);
        let peak = 0;
        let sum = 0;
        for (let i = 0; i < bins.length; i += 1) {
          const v = bins[i];
          sum += v;
          if (v > peak) {
            peak = v;
          }
        }
        const avg = sum / bins.length / 255;
        const loud = peak / 255;
        this.speakLevel.set(Math.min(1, avg * 2.2 + loud * 0.7));
        this.speakFrame = requestAnimationFrame(tick);
      };
      this.speakFrame = requestAnimationFrame(tick);
      await new Promise<void>((resolve) => {
        source.onended = () => resolve();
        source.start();
      });
      if (this.speakFrame && gen === this.speakGen) {
        cancelAnimationFrame(this.speakFrame);
        this.speakFrame = 0;
        this.speakLevel.set(0);
        if (this.speakingId() === messageId && !this.voice.voiceFlow() && !keepSpeaking) {
          this.speakingId.set(null);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  private speakWithBrowser(text: string, messageId: string, keepSpeaking = false): Promise<void> {
    if (!this.ttsSupported) {
      this.speakingId.set(null);
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const utter = new SpeechSynthesisUtterance(text.slice(0, 500));
      const lang = this.locale.speechLang();
      utter.lang = lang;
      utter.rate = BROWSER_SPEECH_RATE;
      const voice = this.pickBrowserVoice(lang);
      if (voice) {
        utter.voice = voice;
      }
      utter.onboundary = () => this.speakLevel.set(0.7);
      utter.onend = () => {
        if (this.speakingId() === messageId && !this.voice.voiceFlow() && !keepSpeaking) {
          this.speakingId.set(null);
        }
        this.speakLevel.set(0);
        resolve();
      };
      utter.onerror = () => {
        this.speakingId.set(null);
        this.speakLevel.set(0);
        resolve();
      };
      this.speakingId.set(messageId);
      window.speechSynthesis.speak(utter);
    });
  }

  private pickBrowserVoice(lang: string): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      return null;
    }
    if (this.browserVoice && this.browserVoiceLang === lang) {
      return this.browserVoice;
    }
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) {
      window.speechSynthesis.onvoiceschanged = () => {
        this.browserVoice = null;
        this.browserVoiceLang = null;
      };
      return null;
    }
    const primary = lang.toLowerCase();
    const prefix = primary.slice(0, 2);
    const exact =
      voices.find((v) => v.lang.toLowerCase() === primary && v.localService) ||
      voices.find((v) => v.lang.toLowerCase() === primary) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(prefix) && v.localService) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ||
      null;
    this.browserVoice = exact;
    this.browserVoiceLang = lang;
    return exact;
  }

  private async startBargeIn(): Promise<void> {
    if (
      this.bargeActive ||
      this.voice.micState() === 'listening' ||
      this.voice.micState() === 'transcribing'
    ) {
      return;
    }
    if (typeof AudioContext === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return;
    }
    this.bargeActive = true;
    this.bargeStartedAt = performance.now();
    this.bargeSpeechFrames = 0;
    try {
      const silero = await this.voice.ensureSilero();
      silero?.reset();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (!this.speakingId()) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        this.bargeActive = false;
        return;
      }
      this.bargeStream = stream;
      const context = new AudioContext();
      this.bargeContext = context;
      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      const mute = context.createGain();
      mute.gain.value = 0;
      source.connect(processor);
      processor.connect(mute);
      mute.connect(context.destination);
      this.bargeScript = processor;
      processor.onaudioprocess = (ev) => {
        if (!this.speakingId() || !this.bargeActive) {
          return;
        }
        if (performance.now() - this.bargeStartedAt < BARGE_IN_GRACE_MS) {
          return;
        }
        const input = ev.inputBuffer.getChannelData(0);
        const copy = new Float32Array(input.length);
        copy.set(input);
        if (silero) {
          void silero.pushPcm(copy, context.sampleRate).then((prob) => {
            if (prob == null || !this.speakingId()) {
              return;
            }
            if (prob >= BARGE_IN_PROB) {
              this.bargeSpeechFrames += 1;
              if (this.bargeSpeechFrames >= BARGE_IN_SPEECH_FRAMES) {
                this.onBargeIn();
              }
            } else {
              this.bargeSpeechFrames = 0;
            }
          });
        } else {
          let sum = 0;
          for (let i = 0; i < copy.length; i += 1) {
            sum += copy[i]! * copy[i]!;
          }
          const rms = Math.sqrt(sum / copy.length);
          if (rms >= SPEECH_RMS) {
            this.bargeSpeechFrames += 1;
            if (this.bargeSpeechFrames >= BARGE_IN_SPEECH_FRAMES) {
              this.onBargeIn();
            }
          } else {
            this.bargeSpeechFrames = 0;
          }
        }
      };
    } catch {
      this.bargeActive = false;
      this.stopBargeIn();
    }
  }

  private onBargeIn(): void {
    if (!this.speakingId() && !this.session.streaming()) {
      return;
    }
    this.session.stopStreaming();
    this.stopSpeaking();
  }

  private stopBargeIn(): void {
    this.bargeActive = false;
    this.bargeSpeechFrames = 0;
    if (this.bargeScript) {
      try {
        this.bargeScript.disconnect();
      } catch {
        /* already disconnected */
      }
      this.bargeScript.onaudioprocess = null;
      this.bargeScript = null;
    }
    if (this.bargeStream) {
      for (const track of this.bargeStream.getTracks()) {
        track.stop();
      }
      this.bargeStream = null;
    }
    void this.bargeContext?.close().catch(() => undefined);
    this.bargeContext = null;
  }
}
