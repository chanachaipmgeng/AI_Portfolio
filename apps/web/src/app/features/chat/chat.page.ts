import { Component, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { LocaleService } from '../../core/locale.service';
import { TranslatePipe } from '../../core/translate.pipe';

interface ChatSource {
  id: string;
  label: string;
  kind: string;
  score?: number;
  channel?: string;
  snippet?: string;
}

interface ChatMessage {
  id?: string;
  role: 'user' | 'assistant';
  text: string;
  question?: string;
  cached?: boolean;
  sources?: ChatSource[];
  feedback?: 'up' | 'down' | null;
  done?: boolean;
}

type MicState = 'idle' | 'listening' | 'unsupported' | 'denied';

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
  imports: [FormsModule, TranslatePipe],
  templateUrl: './chat.page.html',
  styleUrl: './chat.page.scss',
})
export class ChatPage implements OnDestroy {
  readonly locale = inject(LocaleService);

  readonly question = signal(this.locale.t('chat.defaultQuestion'));
  readonly messages = signal<ChatMessage[]>([]);
  readonly streaming = signal(false);
  readonly error = signal<string | null>(null);
  readonly rateLimited = signal(false);
  /** Source id currently shown in citation preview (hover / keyboard focus). */
  readonly previewSourceId = signal<string | null>(null);
  readonly micState = signal<MicState>(createSpeechRecognition() ? 'idle' : 'unsupported');
  readonly speakingId = signal<string | null>(null);
  readonly ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  readonly micAriaLabel = computed(() => {
    const state = this.micState();
    this.locale.locale();
    if (state === 'listening') {
      return this.locale.t('chat.stopVoice');
    }
    if (state === 'unsupported') {
      return this.locale.t('chat.voiceUnsupported');
    }
    if (state === 'denied') {
      return this.locale.t('chat.micDeniedAria');
    }
    return this.locale.t('chat.startVoice');
  });

  private recognition: SpeechRecognitionLike | null = null;
  private baseQuestionBeforeListen = '';

  constructor() {
    effect(() => {
      this.locale.locale();
      this.stopSpeaking();
    });
  }

  ngOnDestroy(): void {
    this.stopListening(true);
    this.stopSpeaking();
  }

  toggleVoice(): void {
    if (this.streaming() || this.micState() === 'unsupported') {
      return;
    }
    if (this.micState() === 'listening') {
      this.stopListening(false);
      return;
    }
    this.startListening();
  }

  async ask(): Promise<void> {
    this.stopListening(true);
    this.stopSpeaking();
    const q = this.question().trim();
    if (!q || this.streaming()) {
      return;
    }

    this.error.set(null);
    this.rateLimited.set(false);
    this.previewSourceId.set(null);
    this.messages.update((items) => [...items, { role: 'user', text: q }]);
    const assistantId = crypto.randomUUID();
    this.messages.update((items) => [
      ...items,
      {
        id: assistantId,
        role: 'assistant',
        text: '',
        question: q,
        sources: [],
        feedback: null,
        done: false,
      },
    ]);
    this.streaming.set(true);

    try {
      const response = await fetch('/api/v1/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ question: q, locale: this.locale.locale() }),
      });

      if (response.status === 429) {
        this.rateLimited.set(true);
        this.error.set(this.locale.t('chat.rateLimit'));
        this.messages.update((items) => items.slice(0, -1));
        return;
      }

      if (!response.ok || !response.body) {
        this.error.set(await this.friendlyHttpError(response));
        this.dropEmptyAssistant();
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
            cached?: boolean;
            sources?: ChatSource[];
            answer?: string;
            message?: string;
          };
          try {
            payload = JSON.parse(line.slice(5).trim());
          } catch {
            continue;
          }

          if (payload.type === 'meta') {
            cached = !!payload.cached;
            sources = payload.sources ?? [];
            this.patchAssistant({ cached, sources });
          } else if (payload.type === 'token' && payload.text) {
            this.appendAssistantToken(payload.text);
          } else if (payload.type === 'done') {
            cached = !!payload.cached || cached;
            sources = payload.sources ?? sources;
            if (payload.answer) {
              this.patchAssistant({ text: payload.answer, cached, sources, done: true });
            } else {
              this.patchAssistant({ cached, sources, done: true });
            }
          } else if (payload.type === 'error') {
            sawError = true;
            this.error.set(this.locale.t('chat.streamError'));
            this.dropEmptyAssistant();
          }
        }
      }

      if (!sawError) {
        const last = this.messages().at(-1);
        if (last?.role === 'assistant' && !last.text.trim()) {
          this.error.set(this.locale.t('chat.noAnswer'));
          this.dropEmptyAssistant();
        } else if (last?.role === 'assistant') {
          this.patchAssistant({ done: true });
        }
      }
    } catch {
      this.error.set(this.locale.t('chat.unreachable'));
      this.dropEmptyAssistant();
    } finally {
      this.streaming.set(false);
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

  private startListening(): void {
    const recognition = createSpeechRecognition();
    if (!recognition) {
      this.micState.set('unsupported');
      return;
    }

    this.stopListening(true);
    this.recognition = recognition;
    this.baseQuestionBeforeListen = this.question().trim();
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
    };

    try {
      recognition.start();
      this.micState.set('listening');
      this.error.set(null);
    } catch {
      this.micState.set('unsupported');
      this.recognition = null;
    }
  }

  private stopListening(abort: boolean): void {
    const recognition = this.recognition;
    if (!recognition) {
      if (this.micState() === 'listening') {
        this.micState.set('idle');
      }
      return;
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

  private async friendlyHttpError(response: Response): Promise<string> {
    if (response.status >= 500) {
      return this.locale.t('chat.unavailable');
    }
    if (response.status === 422) {
      return this.locale.t('chat.invalidQuestion');
    }
    return this.locale.t('chat.requestFailed', { status: response.status });
  }

  private dropEmptyAssistant(): void {
    this.messages.update((items) => {
      const copy = [...items];
      if (copy.at(-1)?.role === 'assistant' && !copy.at(-1)?.text) {
        copy.pop();
      }
      return copy;
    });
  }

  private appendAssistantToken(token: string): void {
    this.messages.update((items) => {
      const copy = [...items];
      const last = copy[copy.length - 1];
      if (!last || last.role !== 'assistant') {
        return copy;
      }
      copy[copy.length - 1] = { ...last, text: last.text + token };
      return copy;
    });
  }

  private patchAssistant(patch: Partial<ChatMessage>): void {
    this.messages.update((items) => {
      const copy = [...items];
      const last = copy[copy.length - 1];
      if (!last || last.role !== 'assistant') {
        return copy;
      }
      copy[copy.length - 1] = { ...last, ...patch };
      return copy;
    });
  }

  private patchMessage(id: string, patch: Partial<ChatMessage>): void {
    this.messages.update((items) =>
      items.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    );
  }
}
