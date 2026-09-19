import {
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { take } from 'rxjs';

import { LocaleService } from '../../core/locale.service';
import { MarkdownPipe } from '../../core/markdown.pipe';
import { TranslatePipe } from '../../core/translate.pipe';
import { CHAT_ICONS } from '../../shared/icons';
import { preferReducedMotion } from '../../shared/motion';
import { ToastService } from '../../shared/toast.service';

interface ChatSource {
  id: string;
  label: string;
  kind: string;
  score?: number;
  channel?: string;
  snippet?: string;
  slug?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  question?: string;
  cached?: boolean;
  sources?: ChatSource[];
  suggestions?: string[];
  feedback?: 'up' | 'down' | null;
  done?: boolean;
}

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

/** Drop truncated JSON fragments such as `["What was` before they become chips. */
export function sanitizeSuggestions(items: unknown): string[] {
  if (!Array.isArray(items)) {
    return [];
  }
  const out: string[] = [];
  for (const raw of items) {
    if (typeof raw !== 'string') {
      continue;
    }
    const text = raw.trim();
    if (!text || /[[\]{}`]/.test(text) || (text.match(/"/g) ?? []).length % 2 === 1) {
      continue;
    }
    const cleaned = text.replace(/^[\s"'`,]+|[\s"'`,]+$/g, '').trim();
    if (cleaned.length < 8 || out.includes(cleaned)) {
      continue;
    }
    out.push(cleaned);
    if (out.length === 3) {
      break;
    }
  }
  return out;
}

function createSpeechRecognition(): SpeechRecognitionLike | null {
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

@Component({
  selector: 'app-chat-page',
  standalone: true,
  imports: [FormsModule, TranslatePipe, RouterLink, MarkdownPipe, ...CHAT_ICONS],
  templateUrl: './chat.page.html',
  styleUrl: './chat.page.scss',
})
export class ChatPage implements OnDestroy {
  readonly locale = inject(LocaleService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly question = signal(this.locale.t('chat.defaultQuestion'));
  readonly messages = signal<ChatMessage[]>([]);
  readonly streaming = signal(false);
  /** SSE status before first token: looking_cache | retrieving */
  readonly streamStage = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly rateLimited = signal(false);
  /** Source id currently shown in citation preview (hover / keyboard focus). */
  readonly previewSourceId = signal<string | null>(null);
  readonly micState = signal<MicState>('idle');
  readonly sttEngine = signal<SttEngine>('none');
  readonly speakingId = signal<string | null>(null);
  readonly copiedId = signal<string | null>(null);
  readonly showJump = signal(false);
  readonly ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  private readonly transcript = viewChild<ElementRef<HTMLElement>>('transcript');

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

  readonly suggestedPrompts = computed(() => {
    this.locale.locale();
    return this.locale.list('chat.suggestedPrompts');
  });

  private recognition: SpeechRecognitionLike | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private waveFrame = 0;
  readonly waveBars = signal<number[]>(Array.from({ length: 24 }, () => 0.2));
  private recordChunks: BlobPart[] = [];
  private baseQuestionBeforeListen = '';
  private sttMaxBytes = 4 * 1024 * 1024;
  /** When true, Web Speech onend must not auto-Ask (abort / Ask already started). */
  private suppressVoiceAutoAsk = false;
  private streamAbort: AbortController | null = null;
  private activeAssistantId: string | null = null;
  private stickToBottom = true;
  private programmaticScroll = false;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    void this.resolveSttEngine();
    this.route.queryParamMap.pipe(take(1)).subscribe((params) => {
      const q = params.get('q')?.trim();
      if (!q) {
        return;
      }
      this.question.set(q);
      void this.router.navigate([], {
        queryParams: { q: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
      void this.ask();
    });
    effect(() => {
      this.messages();
      this.streaming();
      this.streamStage();
      untracked(() => queueMicrotask(() => this.scrollTranscript()));
    });
    effect(() => {
      const loc = this.locale.locale();
      this.stopSpeaking();
      untracked(() => {
        const current = this.question().trim();
        const enDefault = this.locale.tIn('en', 'chat.defaultQuestion');
        const thDefault = this.locale.tIn('th', 'chat.defaultQuestion');
        if (!current || current === enDefault || current === thDefault) {
          this.question.set(this.locale.tIn(loc, 'chat.defaultQuestion'));
        }
      });
    });
  }

  ngOnDestroy(): void {
    this.stopStreaming();
    this.stopListening(true);
    this.stopSpeaking();
    if (this.copyTimer) {
      clearTimeout(this.copyTimer);
    }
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
    if (this.streaming() || this.micState() === 'unsupported' || this.micState() === 'transcribing') {
      return;
    }
    if (this.micState() === 'listening') {
      this.stopListening(false);
      return;
    }
    void this.startListening();
  }

  useSuggestedPrompt(prompt: string): void {
    if (this.streaming() || this.micState() === 'listening' || this.micState() === 'transcribing') {
      return;
    }
    this.question.set(prompt);
    this.error.set(null);
    void this.ask();
  }

  stopStreaming(): void {
    if (this.streamAbort) {
      this.streamAbort.abort();
      this.streamAbort = null;
    }
    if (this.streaming()) {
      this.streaming.set(false);
      this.streamStage.set(null);
      const id = this.activeAssistantId;
      if (id) {
        const msg = this.messages().find((m) => m.id === id);
        if (msg && !msg.text.trim()) {
          this.messages.update((items) => items.filter((m) => m.id !== id));
        } else if (msg) {
          this.patchMessage(id, { done: true });
        }
      }
      this.activeAssistantId = null;
    }
  }

  async ask(): Promise<void> {
    this.suppressVoiceAutoAsk = true;
    this.stopListening(true);
    this.stopSpeaking();
    const q = this.question().trim();
    if (!q || this.streaming()) {
      return;
    }

    this.error.set(null);
    this.rateLimited.set(false);
    this.previewSourceId.set(null);
    this.streamStage.set(null);

    const history = this.buildHistoryPayload();
    const userId = crypto.randomUUID();
    const assistantId = crypto.randomUUID();
    this.activeAssistantId = assistantId;
    this.messages.update((items) => [
      ...items,
      { id: userId, role: 'user', text: q },
      {
        id: assistantId,
        role: 'assistant',
        text: '',
        question: q,
        sources: [],
        suggestions: [],
        feedback: null,
        done: false,
      },
    ]);
    this.streaming.set(true);

    const abort = new AbortController();
    this.streamAbort = abort;

    try {
      const response = await fetch('/api/v1/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({
          question: q,
          locale: this.locale.locale(),
          history,
        }),
        signal: abort.signal,
      });

      if (response.status === 429) {
        this.rateLimited.set(true);
        this.error.set(this.locale.t('chat.rateLimit'));
        this.patchMessage(assistantId, { text: this.locale.t('chat.rateLimit'), done: true });
        return;
      }

      if (!response.ok || !response.body) {
        this.error.set(await this.friendlyHttpError(response));
        this.dropAssistantIfEmpty(assistantId);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let cached = false;
      let sources: ChatSource[] = [];
      let sawError = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const part of parts) {
          const line = part
            .split('\n')
            .map((l) => l.trim())
            .find((l) => l.startsWith('data:'));
          if (!line) {
            continue;
          }
          let payload: {
            type: string;
            text?: string;
            stage?: string;
            cached?: boolean;
            sources?: ChatSource[];
            answer?: string;
            message?: string;
            items?: string[];
          };
          try {
            payload = JSON.parse(line.slice(5).trim());
          } catch {
            continue;
          }

          if (payload.type === 'status' && payload.stage) {
            this.streamStage.set(payload.stage);
          } else if (payload.type === 'meta') {
            cached = !!payload.cached;
            sources = payload.sources ?? [];
            this.patchMessage(assistantId, { cached, sources });
          } else if (payload.type === 'token' && payload.text) {
            this.streamStage.set(null);
            this.appendAssistantToken(assistantId, payload.text);
          } else if (payload.type === 'done') {
            this.streamStage.set(null);
            cached = !!payload.cached || cached;
            sources = payload.sources ?? sources;
            if (payload.answer) {
              this.patchMessage(assistantId, { text: payload.answer, cached, sources, done: true });
            } else {
              this.patchMessage(assistantId, { cached, sources, done: true });
            }
          } else if (payload.type === 'suggestions' && payload.items?.length) {
            const suggestions = sanitizeSuggestions(payload.items);
            if (suggestions.length) {
              this.patchMessage(assistantId, { suggestions });
            }
          } else if (payload.type === 'error') {
            sawError = true;
            this.streamStage.set(null);
            this.error.set(this.locale.t('chat.streamError'));
            this.dropAssistantIfEmpty(assistantId);
          }
        }
      }

      if (!sawError) {
        const last = this.messages().find((m) => m.id === assistantId);
        if (last && !last.text.trim()) {
          this.error.set(this.locale.t('chat.noAnswer'));
          this.dropAssistantIfEmpty(assistantId);
        } else if (last) {
          this.patchMessage(assistantId, { done: true });
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      this.error.set(this.locale.t('chat.unreachable'));
      this.dropAssistantIfEmpty(assistantId);
    } finally {
      if (this.streamAbort === abort) {
        this.streamAbort = null;
      }
      this.streamStage.set(null);
      this.streaming.set(false);
      this.activeAssistantId = null;
    }
  }

  toggleSpeak(message: ChatMessage): void {
    if (!this.ttsSupported || !message.id || !message.text.trim()) {
      return;
    }
    if (this.speakingId() === message.id) {
      this.stopSpeaking();
      return;
    }
    this.stopSpeaking();
    const reduceMotion =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      return;
    }
    const utter = new SpeechSynthesisUtterance(message.text.slice(0, 1200));
    utter.lang = this.locale.speechLang();
    utter.rate = 1.02;
    utter.onend = () => {
      if (this.speakingId() === message.id) {
        this.speakingId.set(null);
      }
    };
    utter.onerror = () => this.speakingId.set(null);
    this.speakingId.set(message.id);
    window.speechSynthesis.speak(utter);
  }

  stopSpeaking(): void {
    if (this.ttsSupported) {
      window.speechSynthesis.cancel();
    }
    this.speakingId.set(null);
  }

  async sendFeedback(message: ChatMessage, rating: 'up' | 'down'): Promise<void> {
    if (!message.id || message.feedback || !message.done) {
      return;
    }
    this.patchMessage(message.id, { feedback: rating });
    try {
      await fetch('/api/v1/chat/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId: message.id,
          rating,
          question: message.question ?? '',
          answerSnippet: message.text.slice(0, 1500),
          sources: (message.sources ?? []).slice(0, 12),
        }),
      });
    } catch {
      this.patchMessage(message.id, { feedback: null });
    }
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

  exportMarkdown(): void {
    const lines = [`# Chat — ${new Date().toISOString().slice(0, 10)}`, ''];
    for (const message of this.messages()) {
      if (message.role === 'user') {
        lines.push(`**Q:** ${message.text.trim()}`, '');
        continue;
      }
      lines.push(`**A:** ${message.text.trim()}`, '');
      const sources = message.sources ?? [];
      if (sources.length) {
        lines.push('Sources:');
        sources.forEach((source, index) => {
          const href = source.slug ? ` (/work/${source.slug})` : '';
          lines.push(`- [${index + 1}] ${source.kind}: ${source.label}${href}`);
        });
        lines.push('');
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ai-portfolio-chat-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.md`;
    link.click();
    URL.revokeObjectURL(url);
    this.toast.show(this.locale.t('chat.exported'), { tone: 'success' });
  }

  private buildHistoryPayload(): { role: 'user' | 'assistant'; text: string }[] {
    const done = this.messages().filter(
      (m) => (m.role === 'user' && m.text.trim()) || (m.role === 'assistant' && m.done && m.text.trim()),
    );
    const turns = done.slice(-6).map((m) => ({
      role: m.role,
      text: m.text.slice(0, 1500),
    }));
    return turns;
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
    if (this.sttEngine() === 'server') {
      await this.startWhisperRecording();
      return;
    }
    this.startWebSpeechListening();
  }

  private async startWhisperRecording(): Promise<void> {
    this.stopListening(true);
    this.clearStockQuestionForVoice();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      this.mediaStream = stream;
      this.startWave(stream);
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
        this.micState.set('idle');
      };
      recorder.onstop = () => {
        void this.finishWhisperRecording(recorder.mimeType || 'audio/webm');
      };
      recorder.start(250);
      this.micState.set('listening');
    } catch {
      this.micState.set('denied');
      this.error.set(this.locale.t('chat.micDenied'));
      this.stopMediaTracks();
    }
  }

  private async finishWhisperRecording(mimeType: string): Promise<void> {
    this.stopMediaTracks();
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

    this.micState.set('transcribing');
    try {
      const form = new FormData();
      const ext = mimeType.includes('wav') ? 'wav' : 'webm';
      form.append('file', blob, `voice.${ext}`);
      form.append('locale', this.locale.locale());
      const res = await fetch('/api/v1/chat/transcribe', { method: 'POST', body: form });
      if (res.status === 429) {
        this.rateLimited.set(true);
        this.error.set(this.locale.t('chat.rateLimit'));
        this.micState.set('idle');
        return;
      }
      if (res.status === 503) {
        this.sttEngine.set(createSpeechRecognition() ? 'webspeech' : 'none');
        this.error.set(this.locale.t('chat.sttUnavailable'));
        this.micState.set(this.sttEngine() === 'none' ? 'unsupported' : 'idle');
        return;
      }
      if (!res.ok) {
        this.error.set(this.locale.t('chat.voiceFailed'));
        this.micState.set('idle');
        return;
      }
      const body = (await res.json()) as { text?: string };
      const spoken = (body.text || '').trim();
      if (!spoken) {
        this.error.set(this.locale.t('chat.voiceFailed'));
        this.micState.set('idle');
        return;
      }
      const merged = [this.baseQuestionBeforeListen, spoken].filter(Boolean).join(' ').trim();
      this.question.set(merged || spoken);
      this.micState.set('idle');
      void this.ask();
    } catch {
      this.error.set(this.locale.t('chat.voiceFailed'));
      this.micState.set('idle');
    }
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
    recognition.lang = this.locale.speechLang();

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
    };

    recognition.onend = () => {
      if (this.micState() === 'listening') {
        this.micState.set('idle');
      }
      this.recognition = null;
      if (this.suppressVoiceAutoAsk) {
        return;
      }
      const q = this.question().trim();
      if (q && !this.streaming()) {
        void this.ask();
      }
    };

    try {
      recognition.start();
      this.micState.set('listening');
      this.startCssWave();
      this.error.set(null);
    } catch {
      this.micState.set('unsupported');
      this.recognition = null;
    }
  }

  private stopListening(abort: boolean): void {
    this.stopWave();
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

  private startWave(stream: MediaStream): void {
    this.stopWave();
    if (preferReducedMotion() || typeof AudioContext === 'undefined') {
      this.waveBars.set(Array.from({ length: 24 }, () => 0.35));
      return;
    }
    try {
      const context = new AudioContext();
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      this.audioContext = context;
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = (): void => {
        analyser.getByteFrequencyData(data);
        const step = Math.max(1, Math.floor(data.length / 24));
        this.waveBars.set(Array.from({ length: 24 }, (_, index) => (data[index * step] ?? 0) / 255));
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
    void this.audioContext?.close().catch(() => undefined);
    this.audioContext = null;
    this.waveBars.set(Array.from({ length: 24 }, () => 0.2));
  }

  private async friendlyHttpError(response: Response): Promise<string> {
    if (response.status >= 500) {
      return this.locale.t('chat.unavailable');
    }
    if (response.status === 422) {
      return this.locale.t('chat.invalidQuestion');
    }
    return this.locale.t('chat.requestFailed', { status: response.status });
  }

  private dropAssistantIfEmpty(id: string): void {
    this.messages.update((items) => {
      const msg = items.find((m) => m.id === id);
      if (msg && !msg.text.trim()) {
        return items.filter((m) => m.id !== id);
      }
      return items;
    });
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

  private appendAssistantToken(id: string, token: string): void {
    this.messages.update((items) =>
      items.map((m) => (m.id === id && m.role === 'assistant' ? { ...m, text: m.text + token } : m)),
    );
  }

  private patchMessage(id: string, patch: Partial<ChatMessage>): void {
    this.messages.update((items) => items.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }
}
