import { AudioSfxService } from '../../core/audio-sfx.service';
import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { ChatMessage, ChatSessionService, ChatSource } from '../../core/chat-session.service';
import { GestureBridgeService } from '../../core/gesture-bridge.service';
import { LocaleService } from '../../core/locale.service';
import { MarkdownPipe } from '../../core/markdown.pipe';
import { TranslatePipe } from '../../core/translate.pipe';
import { CHAT_ICONS } from '../../shared/icons';
import { preferReducedMotion } from '../../shared/motion';
import { AuraOrbComponent } from './aura-orb.component';
import { TTS_CHUNK_CHARS, softSpeakEnd, speakableText, speechChunks } from './speech-text';
import { unlockSpeechPlayback } from './unlock-speech';
import { SileroVad, isSpeechProb } from './silero-vad';

type MicState = 'idle' | 'listening' | 'transcribing' | 'unsupported' | 'denied';
/** Server MediaRecorder STT (Gemini/Whisper) vs browser Web Speech. */
type SttEngine = 'server' | 'webspeech' | 'none';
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
const TTS_VOICE_KEY = 'ai_portfolio_tts_voice';
const GESTURE_CONTROL_KEY = 'ai_portfolio_gesture_control';
/** Hard cap so a forgotten mic never hits the 4 MB upload limit. */
export const MAX_RECORD_SECONDS = 45;
/** Silence after speech that ends a recording automatically. */
const SILENCE_MS = 1400;
const MIN_RECORD_MS = 1200;
/** Time-domain RMS thresholds (0..1) — fallback when Silero VAD is unavailable. */
const SPEECH_RMS = 0.045;
const SILENCE_RMS = 0.02;
/** Barge-in: ignore mic for this long after Speak starts (speaker echo). */
const BARGE_IN_GRACE_MS = 800;
/** Barge-in needs consecutive high-prob frames before interrupting. */
const BARGE_IN_SPEECH_FRAMES = 3;
const BARGE_IN_PROB = 0.7;
const REVIEW_SECONDS = 2;
/** Brief gap between spoken sentences so playback does not feel clipped. */
const SPEECH_CHUNK_GAP_MS = 220;
/** Browser fallback: Windows Thai voices especially rush at 1.0. */
const BROWSER_SPEECH_RATE = 0.88;
/** Server TTS for one sentence takes 1–5 s; past this the browser voice is the better wait. */
const TTS_FETCH_TIMEOUT_MS = 10_000;
/** One `/chat/tts` at a time was too strict for sentence overlap — allow two. */
const TTS_MAX_INFLIGHT = 2;
/** After a 429/503 from `/chat/tts`, speak with the browser voice for this long, no round trip. */
const TTS_PAUSE_AFTER_FAILURE_MS = 60_000;
/** Upload + transcription of a ≤45 s clip; the API gives up on a stuck model at 20 s each. */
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

/** Transcript + composer shared by the shell Ask dock. */
@Component({
  selector: 'app-chat-panel',
  standalone: true,
  imports: [FormsModule, TranslatePipe, RouterLink, MarkdownPipe, AuraOrbComponent, ...CHAT_ICONS],
  templateUrl: './chat-panel.component.html',
  styleUrl: './chat-panel.component.scss',
  host: { '[class.panel--dock]': 'variant() === "dock"' },
})


export class ChatPanelComponent implements OnDestroy {
  readonly variant = input<'page' | 'dock'>('page');

  readonly locale = inject(LocaleService);
  readonly session = inject(ChatSessionService);
  private readonly gestureBridge = inject(GestureBridgeService);
  private readonly sfx = inject(AudioSfxService);

  readonly question = this.session.question;
  readonly messages = this.session.messages;
  readonly streaming = this.session.streaming;
  readonly streamStage = this.session.streamStage;
  readonly error = this.session.error;
  readonly rateLimited = this.session.rateLimited;

  /** Source id currently shown in citation preview (hover / keyboard focus). */
  readonly previewSourceId = signal<string | null>(null);
  readonly micState = signal<MicState>('idle');
  readonly sttEngine = signal<SttEngine>('none');
  readonly autoSend = signal(readStored(VOICE_AUTOSEND_KEY) !== 'off');
  readonly ttsVoices = signal<Array<{ id: string; label: string }>>([]);
  readonly ttsVoiceId = signal(readStored(TTS_VOICE_KEY) || '');
  readonly ttsProviders = signal<string[]>([]);
  readonly gestureControl = signal(readStored(GESTURE_CONTROL_KEY) === 'on');
  readonly recordSeconds = signal(0);
  /** Seconds left before a transcript is sent; null when not counting. */
  readonly reviewCountdown = signal<number | null>(null);
  /** True from transcribe start until the voice-initiated answer finishes. */
  readonly voiceFlow = signal(false);
  readonly voiceRetryAvailable = signal(false);
  readonly speakingId = signal<string | null>(null);
  /** Current TTS / browser-voice chunk shown under the orb. */
  readonly speakingText = signal('');
  readonly speakingMessage = computed(() => {
    const id = this.speakingId();
    if (!id) return null;
    return this.messages().find((m) => m.id === id) ?? null;
  });
  readonly copiedId = signal<string | null>(null);
  readonly showJump = signal(false);
  readonly ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  readonly maxRecordSeconds = MAX_RECORD_SECONDS;

  private readonly transcript = viewChild<ElementRef<HTMLElement>>('transcript');
  private readonly questionBox = viewChild<ElementRef<HTMLTextAreaElement>>('questionBox');

  readonly micAriaLabel = computed(() => {
    const state = this.micState();
    this.locale.locale();
    if (state === 'listening') {
      return this.locale.t('chat.stopVoice');
    }
    if (state === 'transcribing') {
      return this.locale.t('chat.transcribing');
    }
    if (state === 'unsupported') {
      return this.locale.t('chat.voiceUnsupported');
    }
    if (state === 'denied') {
      return this.locale.t('chat.micDeniedAria');
    }
    return this.locale.t('chat.startVoice');
  });

  readonly recordClock = computed(() => {
    const s = this.recordSeconds();
    return `0:${String(s).padStart(2, '0')} / 0:${MAX_RECORD_SECONDS}`;
  });

  /** 1 transcribe · 2 search · 3 answer — only while a voice question is in flight. */
  readonly voiceStep = computed<0 | 1 | 2 | 3>(() => {
    if (!this.voiceFlow()) {
      return 0;
    }
    if (this.micState() === 'transcribing') {
      return 1;
    }
    if (this.streaming()) {
      return this.streamStage() ? 2 : 3;
    }
    return 0;
  });

  readonly micLevel = signal(0);
  readonly speakLevel = signal(0);

  readonly auraLevel = computed(() => {
    if (this.micState() === 'listening') {
      return this.micLevel();
    }
    if (this.speakingId()) {
      return this.speakLevel();
    }
    return 0;
  });

  readonly suggestedPrompts = computed(() => {
    this.locale.locale();
    return this.locale.list('chat.suggestedPrompts').slice(0, 3);
  });

  readonly contextPrompt = computed(() => {
    const context = this.session.pageContext();
    this.locale.locale();
    if (!context) {
      return null;
    }
    return this.locale.t('chat.contextPrompt', { title: context.title });
  });

  private recognition: SpeechRecognitionLike | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private playbackContext: AudioContext | null = null;
  private playbackSource: AudioBufferSourceNode | null = null;
  /** In-flight `/chat/tts` fetches, aborted together by Stop. */
  private readonly ttsFetches = new Set<AbortController>();
  /** Chunks waiting for one of the `TTS_MAX_INFLIGHT` slots. */
  private readonly ttsWaiters: Array<() => void> = [];
  /** Server speech is known to be down until this time (ms epoch); 0 = try it. */
  private ttsPausedUntil = 0;
  /** First successful `X-TTS-Provider` in this Speak turn — keep the same voice. */
  private ttsStickyProvider: 'gemini' | 'elevenlabs' | null = null;
  /** Serializes the first TTS fetch until a provider sticks (avoids multi-voice races). */
  private ttsStickyLock: Promise<void> = Promise.resolve();
  /** Stable browser voice for the current UI locale (speechSynthesis fallback). */
  private browserVoice: SpeechSynthesisVoice | null = null;
  private browserVoiceLang: string | null = null;
  private speakFrame = 0;
  private speakGen = 0;
  private speakChain: Promise<void> = Promise.resolve();
  private spokenMessageId: string | null = null;
  private spokenChars = 0;
  private waveFrame = 0;
  private vadTimer: ReturnType<typeof setInterval> | null = null;
  private clockTimer: ReturnType<typeof setInterval> | null = null;
  private reviewTimer: ReturnType<typeof setInterval> | null = null;
  private recordStartedAt = 0;
  private lastSpeechAt = 0;
  private heardSpeech = false;
  readonly waveBars = signal<number[]>(Array.from({ length: 24 }, () => 0.2));
  private recordChunks: BlobPart[] = [];
  private lastVoiceBlob: Blob | null = null;
  private baseQuestionBeforeListen = '';
  private sttMaxBytes = 4 * 1024 * 1024;
  /** When true, Web Speech onend must not auto-Ask (abort / Ask already started). */
  private suppressVoiceAutoAsk = false;
  private stickToBottom = true;
  private programmaticScroll = false;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private silero: SileroVad | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private monitorSource: MediaStreamAudioSourceNode | null = null;
  private bargeStream: MediaStream | null = null;
  private bargeContext: AudioContext | null = null;
  private bargeScript: ScriptProcessorNode | null = null;
  private bargeStartedAt = 0;
  private bargeSpeechFrames = 0;
  private bargeActive = false;
  /** After the first locale effect run, locale switches cancel in-flight Speak. */
  private localeSpeechBound = false;
  private lastGestureTs = 0;

  constructor() {
    this.sfx.playStartup();
    void this.resolveSttEngine();
    void this.loadTtsVoices();
    effect(() => {
      this.messages();
      this.streaming();
      this.streamStage();
      untracked(() => queueMicrotask(() => this.scrollTranscript()));
    });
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
      const messages = this.messages();
      const last = messages.at(-1);
      if (!last || last.role !== 'assistant' || !last.id) {
        return;
      }
      // Re-run when the stream ends so Thai answers without punctuation still flush.
      this.streaming();
      untracked(() => this.consumeSentences(last));
    });
    effect(() => {
      if (!this.streaming()) {
        untracked(() => this.voiceFlow.set(false));
      }
    });
    effect(() => {
      const loc = this.locale.locale();
      // Skip the first run: Ask dock `@defer`s this panel, so an in-flight Ask may
      // already have `speakNextAnswer` set before we mount — do not clear it.
      if (this.localeSpeechBound) {
        this.stopSpeaking();
        this.browserVoice = null;
        this.browserVoiceLang = null;
      } else {
        this.localeSpeechBound = true;
      }
      untracked(() => {
        const current = this.question().trim();
        const enDefault = this.locale.tIn('en', 'chat.defaultQuestion');
        const thDefault = this.locale.tIn('th', 'chat.defaultQuestion');
        if (!current || current === enDefault || current === thDefault) {
          this.question.set(this.locale.tIn(loc, 'chat.defaultQuestion'));
        }
      });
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

  ngOnDestroy(): void {
    this.stopListening(true);
    this.cancelReview();
    this.stopSpeaking();
    this.stopBargeIn();
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('speak-stage-open');
    }
    if (this.copyTimer) {
      clearTimeout(this.copyTimer);
    }
  }

  @HostListener('document:keydown', ['$event'])
  onGlobalKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.speakingId()) {
      event.preventDefault();
      event.stopPropagation();
      this.stopSpeaking();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'm') {
      event.preventDefault();
      this.toggleVoice();
    }
  }

  onStageKey(event: KeyboardEvent): void {
    if (event.key !== 'Escape') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.stopSpeaking();
  }

  onTranscriptScroll(): void {
    if (this.programmaticScroll) {
      return;
    }
    const el = this.transcript()?.nativeElement;
    if (!el) {
      return;
    }
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    this.stickToBottom = distance < 80;
    this.showJump.set(!this.stickToBottom && this.messages().length > 0);
  }

  jumpToLatest(): void {
    this.stickToBottom = true;
    this.scrollTranscript(true);
  }

  onQuestionInput(value: string): void {
    this.question.set(value);
    // Typing means the visitor is reviewing the transcript — do not auto-send.
    this.cancelReview();
  }

  onQuestionKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void this.ask();
    }
  }

  async copyAnswer(message: ChatMessage): Promise<void> {
    if (!message.text.trim()) {
      return;
    }
    try {
      await navigator.clipboard.writeText(message.text);
      this.copiedId.set(message.id);
      if (this.copyTimer) {
        clearTimeout(this.copyTimer);
      }
      this.copyTimer = setTimeout(() => {
        if (this.copiedId() === message.id) {
          this.copiedId.set(null);
        }
      }, 1600);
    } catch {
      this.copiedId.set(null);
    }
  }

  toggleVoice(): void {
    this.sfx.playTick();
    if (this.streaming() || this.micState() === 'unsupported' || this.micState() === 'transcribing') {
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

  onTtsVoiceChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.ttsVoiceId.set(value);
    writeStored(TTS_VOICE_KEY, value);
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

  toggleGestureControl(): void {
    const next = !this.gestureControl();
    this.gestureControl.set(next);
    writeStored(GESTURE_CONTROL_KEY, next ? 'on' : 'off');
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
    if (!blob || this.micState() !== 'idle' || this.streaming()) {
      return;
    }
    this.error.set(null);
    void this.transcribeBlob(blob);
  }

  useSuggestedPrompt(prompt: string): void {
    if (this.streaming() || this.micState() === 'listening' || this.micState() === 'transcribing') {
      return;
    }
    this.cancelReview();
    this.question.set(prompt);
    this.error.set(null);
    void this.ask();
  }

  stopStreaming(): void {
    this.session.stopStreaming();
  }

  async ask(): Promise<void> {
    this.sfx.playTick();
    this.suppressVoiceAutoAsk = true;
    this.cancelReview();
    this.stopListening(true);
    this.stopSpeaking();
    this.previewSourceId.set(null);
    this.voiceRetryAvailable.set(false);
    // unlockSpeechPlayback also runs inside session.ask(); keep a local AudioContext warm.
    this.playbackContext = unlockSpeechPlayback(this.playbackContext) ?? this.playbackContext;
    await this.session.ask();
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
    // Same pipeline as a voice Ask: every chunk's download starts now, playback is queued,
    // so the first words arrive in ~2-4 s instead of one 12-15 s request for the whole text.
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
    // Sentence punctuation or a line break (Thai prose has no sentence punctuation; the
    // answers are paragraph- and bullet-structured, so newlines are the natural boundary).
    const marks = [...pending.matchAll(/[.!?。](?:\s|$)|\n/g)];
    let end = 0;
    if (message.done && pending.trim()) {
      end = pending.length;
    } else if (marks.length) {
      const last = marks[marks.length - 1];
      end = (last.index ?? 0) + last[0].length;
    } else {
      // Typed Thai answers often lack `.` — soft-flush so Speak starts before SSE `done`.
      end = softSpeakEnd(pending);
    }
    if (end <= 0) {
      return;
    }
    const raw = pending.slice(0, end);
    const spoken = speakableText(raw);
    if (spoken.length < 8) {
      // Skip citation-only slices but still advance so we do not stall.
      this.spokenChars += end;
      return;
    }
    this.spokenChars += end;
    const id = message.id;
    // Open the stage as soon as we have speakable text (TTS may still be fetching).
    if (!this.speakingId()) {
      this.speakingId.set(id);
    }
    for (const chunk of speechChunks(spoken, TTS_CHUNK_CHARS, Number.POSITIVE_INFINITY)) {
      this.enqueueSpeech(chunk, id);
    }
    this.scheduleSpeakIdleClear(this.speakGen, id);
  }

  /** Drop the stage when the queue drains (keeps speakingId across sentence chunks). */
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

  /** Queue one chunk: the download starts now, while earlier chunks are still playing. */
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

  /** Server speech for one sentence, decoded. Null on timeout, error, or Stop → caller falls back. */
  private async fetchTtsBuffer(text: string, gen: number): Promise<AudioBuffer | null> {
    const trimmed = text.trim().slice(0, 500);
    if (!trimmed || typeof AudioContext === 'undefined' || Date.now() < this.ttsPausedUntil) {
      return null;
    }
    if (this.ttsFetches.size >= TTS_MAX_INFLIGHT) {
      await new Promise<void>((resolve) => this.ttsWaiters.push(resolve));
    }
    if (gen !== this.speakGen || Date.now() < this.ttsPausedUntil) {
      this.releaseTtsSlot();
      return null;
    }

    // Until the first clip sticks a provider, only one fetch runs — later chunks reuse it.
    let releaseSticky = (): void => undefined;
    if (!this.ttsStickyProvider) {
      const prior = this.ttsStickyLock;
      this.ttsStickyLock = new Promise<void>((resolve) => {
        releaseSticky = resolve;
      });
      await prior;
      if (gen !== this.speakGen || Date.now() < this.ttsPausedUntil) {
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
        // Quota or every speech model down: the browser voice speaks the rest of this minute.
        this.ttsPausedUntil = Date.now() + TTS_PAUSE_AFTER_FAILURE_MS;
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

  /** Play one decoded chunk. `keepSpeaking` leaves the Speaking state on for the next chunk. */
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
        if (this.speakingId() === messageId && !this.voiceFlow() && !keepSpeaking) {
          this.speakingId.set(null);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  /** Browser voice for one sentence. Resolves when it ends so queued sentences do not overlap. */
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
        if (this.speakingId() === messageId && !this.voiceFlow() && !keepSpeaking) {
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

  /** Same OS voice for the whole Speak turn (and subsequent turns in the same locale). */
  private pickBrowserVoice(lang: string): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      return null;
    }
    if (this.browserVoice && this.browserVoiceLang === lang) {
      return this.browserVoice;
    }
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) {
      // Chromium loads voices async; warm the list for the next chunk.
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

  sendFeedback(message: ChatMessage, rating: 'up' | 'down'): void {
    void this.session.sendFeedback(message, rating);
  }

  showSourcePreview(sourceId: string): void {
    this.previewSourceId.set(sourceId);
  }

  hideSourcePreview(sourceId: string): void {
    if (this.previewSourceId() === sourceId) {
      this.previewSourceId.set(null);
    }
  }

  sourcePreview(source: ChatSource): string {
    if (source.snippet?.trim()) {
      return source.snippet.trim();
    }
    const bits = [source.kind, source.channel, source.score != null ? `score ${source.score}` : null]
      .filter(Boolean)
      .join(' · ');
    return bits || source.label;
  }

  caseStudyHref(source: ChatSource): string | null {
    if (source.kind !== 'Project' || !source.slug?.trim()) {
      return null;
    }
    return `/work/${source.slug.trim()}`;
  }

  sourceCited(message: ChatMessage, source: ChatSource): boolean {
    const text = message.text.toLowerCase();
    const label = source.label.trim().toLowerCase();
    if (!label) {
      return false;
    }
    return text.includes(label) || text.includes(`(${source.kind.toLowerCase()}: ${label})`);
  }

  isLast(message: ChatMessage): boolean {
    return this.session.isLastMessage(message.id);
  }

  onCiteHover(event: Event): void {
    const mark = (event.target as HTMLElement | null)?.closest?.('.cite') as HTMLElement | null;
    const id = mark?.dataset['source'];
    if (id) {
      this.previewSourceId.set(id);
    }
  }

  onCiteLeave(event: Event): void {
    const mark = (event.target as HTMLElement | null)?.closest?.('.cite');
    if (mark) {
      this.previewSourceId.set(null);
    }
  }

  onCiteClick(event: Event): void {
    const mark = (event.target as HTMLElement | null)?.closest?.('.cite') as HTMLElement | null;
    const id = mark?.dataset['source'];
    if (!id) {
      return;
    }
    document.getElementById(`cite-chip-${id}`)?.focus();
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
    const current = this.question().trim();
    const enDefault = this.locale.tIn('en', 'chat.defaultQuestion');
    const thDefault = this.locale.tIn('th', 'chat.defaultQuestion');
    if (!current || current === enDefault || current === thDefault) {
      this.question.set('');
      this.baseQuestionBeforeListen = '';
    } else {
      this.baseQuestionBeforeListen = current;
    }
  }

  private async startListening(): Promise<void> {
    this.error.set(null);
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
      this.error.set(this.locale.t('chat.micDenied'));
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
        this.error.set(this.locale.t('chat.voiceFailed'));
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
      // Permission was granted but recording could not start — keep the mic usable.
      this.mediaRecorder = null;
      this.stopMediaTracks();
      this.stopClocks();
      this.micState.set('idle');
      this.error.set(this.locale.t('chat.voiceFailed'));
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
      this.error.set(this.locale.t('chat.voiceFailed'));
      return;
    }
    if (blob.size > this.sttMaxBytes) {
      this.micState.set('idle');
      this.error.set(this.locale.t('chat.audioTooLarge'));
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
        this.rateLimited.set(true);
        this.error.set(this.locale.t('chat.sttRateLimit'));
        this.failVoice(true);
        return;
      }
      if (res.status === 503) {
        this.sttEngine.set(createSpeechRecognition() ? 'webspeech' : 'none');
        this.error.set(this.locale.t('chat.sttUnavailable'));
        this.voiceFlow.set(false);
        this.micState.set(this.sttEngine() === 'none' ? 'unsupported' : 'idle');
        return;
      }
      if (!res.ok) {
        this.error.set(this.locale.t('chat.voiceFailed'));
        this.failVoice(true);
        return;
      }
      const body = (await res.json()) as { text?: string };
      const spoken = (body.text || '').trim();
      if (!spoken) {
        this.error.set(this.locale.t('chat.voiceEmpty'));
        this.failVoice(false);
        return;
      }
      this.acceptTranscript(spoken);
    } catch {
      this.error.set(this.locale.t('chat.voiceFailed'));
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
    this.question.set(merged || spoken);
    this.micState.set('idle');
    this.error.set(null);
    if (!this.autoSend()) {
      this.voiceFlow.set(false);
      queueMicrotask(() => this.questionBox()?.nativeElement.focus());
      return;
    }
    this.cancelReview();
    this.reviewCountdown.set(REVIEW_SECONDS);
    this.reviewTimer = setInterval(() => {
      const left = (this.reviewCountdown() ?? 1) - 1;
      if (left <= 0) {
        this.cancelReview();
        if (!this.streaming()) {
          void this.ask();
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
      this.question.set(merged || spoken);
    };

    recognition.onerror = (event) => {
      this.suppressVoiceAutoAsk = true;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.micState.set('denied');
        this.error.set(this.locale.t('chat.micDenied'));
      } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
        this.error.set(this.locale.t('chat.voiceFailed'));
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
      const q = this.question().trim();
      if (q && !this.streaming()) {
        this.voiceFlow.set(true);
        this.acceptTranscript('');
      }
    };

    try {
      recognition.start();
      this.micState.set('listening');
      this.startCssWave();
      this.startClocks();
      this.error.set(null);
    } catch {
      this.micState.set('unsupported');
      this.recognition = null;
    }
  }

  private stopListening(abort: boolean): void {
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

  private stopMediaTracks(): void {
    this.stopWave();
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
  }

  /** Recording clock + hard cap; shared by both engines. */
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

  /** Only the clock — the VAD interval belongs to the analyser and is cleared in `stopWave`. */
  private stopClocks(): void {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
  }

  /**
   * One AnalyserNode drives the waveform (rAF, skipped under reduced motion).
   * Silence detection prefers Silero VAD (ScriptProcessor PCM → 16 kHz frames);
   * falls back to time-domain RMS when the model is unavailable.
   */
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
            if (this.heardSpeech && longEnough && now - this.lastSpeechAt >= SILENCE_MS) {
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
          if (this.heardSpeech && longEnough && now - this.lastSpeechAt >= SILENCE_MS) {
            if (this.micState() === 'listening') {
              this.stopListening(false);
            }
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

  /** Listen for user speech while Speak is playing; stops TTS + SSE (does not auto-Ask). */
  private async startBargeIn(): Promise<void> {
    if (this.bargeActive || this.micState() === 'listening' || this.micState() === 'transcribing') {
      return;
    }
    if (typeof AudioContext === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return;
    }
    this.bargeActive = true;
    this.bargeStartedAt = performance.now();
    this.bargeSpeechFrames = 0;
    try {
      if (!this.silero) {
        this.silero = await SileroVad.ensure();
      }
      this.silero?.reset();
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
        if (this.silero) {
          void this.silero.pushPcm(copy, context.sampleRate).then((prob) => {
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
    if (!this.speakingId() && !this.streaming()) {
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

  private scrollTranscript(force = false): void {
    const el = this.transcript()?.nativeElement;
    if (!el || (!force && !this.stickToBottom)) {
      return;
    }
    this.programmaticScroll = true;
    el.scrollTop = el.scrollHeight;
    this.stickToBottom = true;
    this.showJump.set(false);
    requestAnimationFrame(() => {
      this.programmaticScroll = false;
    });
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
