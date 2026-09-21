import { Injectable, inject, signal } from '@angular/core';

import { LocaleService } from './locale.service';
import { preferReducedMotion } from '../shared/motion';
import { unlockSpeechPlayback } from '../features/chat/unlock-speech';
import { ToastService } from '../shared/toast.service';

export interface ChatSource {
  id: string;
  label: string;
  kind: string;
  score?: number;
  channel?: string;
  snippet?: string;
  slug?: string;
}

export interface ChatMessage {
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

/** Page the visitor is reading while the Ask dock is open (drives the context chip). */
export interface ChatPageContext {
  kind: 'project';
  slug: string;
  title: string;
}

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

/**
 * One conversation shared by every Ask surface (Ask dock FAB / tab / palette / hub / in-page CTAs).
 */
@Injectable({ providedIn: 'root' })
export class ChatSessionService {
  private readonly locale = inject(LocaleService);
  private readonly toast = inject(ToastService);

  readonly question = signal(this.locale.t('chat.defaultQuestion'));
  readonly messages = signal<ChatMessage[]>([]);
  readonly streaming = signal(false);
  /** SSE status before first token: looking_cache | retrieving | generating */
  readonly streamStage = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly rateLimited = signal(false);
  readonly dockOpen = signal(false);
  readonly pageContext = signal<ChatPageContext | null>(null);
  /**
   * When true, the chat panel streams the next assistant answer through TTS
   * (typed Ask, Voice, hero, palette — any `ask()` path).
   */
  readonly speakNextAnswer = signal(false);
  /** Anonymous Redis thread id (24h TTL); empty until first hydrate/create. */
  readonly threadId = signal<string | null>(null);
  /** Element to refocus when the dock closes. */
  private dockOpener: HTMLElement | null = null;

  private streamAbort: AbortController | null = null;
  private activeAssistantId: string | null = null;
  private threadHydrated = false;

  private readonly THREAD_KEY = 'ai_portfolio_thread_id';

  constructor() {
    void this.hydrateThread();
  }

  private async hydrateThread(): Promise<void> {
    if (this.threadHydrated || typeof window === 'undefined') {
      return;
    }
    this.threadHydrated = true;
    let id = localStorage.getItem(this.THREAD_KEY);
    try {
      if (!id) {
        const created = await fetch('/api/v1/chat/threads', { method: 'POST' });
        if (!created.ok) {
          return;
        }
        const body = (await created.json()) as { threadId?: string };
        id = body.threadId ?? null;
        if (id) {
          localStorage.setItem(this.THREAD_KEY, id);
        }
      }
      if (!id) {
        return;
      }
      this.threadId.set(id);
      const res = await fetch(`/api/v1/chat/threads/${encodeURIComponent(id)}`);
      if (!res.ok) {
        return;
      }
      const data = (await res.json()) as {
        turns?: Array<{ role: 'user' | 'assistant'; text: string }>;
      };
      if (!data.turns?.length || this.messages().length) {
        return;
      }
      this.messages.set(
        data.turns.map((turn) => ({
          id: crypto.randomUUID(),
          role: turn.role,
          text: turn.text,
          done: true,
        })),
      );
    } catch {
      /* Redis/API optional — keep in-memory thread */
    }
  }

  private async persistThreadTurns(
    turns: Array<{ role: 'user' | 'assistant'; text: string }>,
  ): Promise<void> {
    const id = this.threadId();
    if (!id || !turns.length) {
      return;
    }
    try {
      await fetch(`/api/v1/chat/threads/${encodeURIComponent(id)}/append`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          turns: turns.map((t) => ({ ...t, ts: Date.now() / 1000 })),
        }),
      });
    } catch {
      /* ignore */
    }
  }

  openDock(opener?: HTMLElement | null): void {
    this.dockOpener = opener ?? (document.activeElement as HTMLElement | null);
    this.dockOpen.set(true);
  }

  closeDock(restoreFocus = true): void {
    if (!this.dockOpen()) {
      return;
    }
    this.dockOpen.set(false);
    const opener = this.dockOpener;
    this.dockOpener = null;
    if (!restoreFocus) {
      return;
    }
    // The launcher is re-rendered after close (it is hidden while the dock is open),
    // so wait a frame and fall back to the live launcher when the opener is detached.
    requestAnimationFrame(() => {
      const target = opener?.isConnected
        ? opener
        : document.querySelector<HTMLElement>('.ask-ai-launch');
      target?.focus();
    });
  }

  setPageContext(context: ChatPageContext | null): void {
    this.pageContext.set(context);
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

  clearSpeakNext(): void {
    this.speakNextAnswer.set(false);
  }

  async ask(): Promise<void> {
    const q = this.question().trim();
    if (!q || this.streaming()) {
      return;
    }

    this.error.set(null);
    this.rateLimited.set(false);
    this.streamStage.set(null);
    // Auto-speak for every Ask (typed, voice, hero, palette) unless reduced motion.
    this.speakNextAnswer.set(!preferReducedMotion());
    // Same click/Enter must unlock audio — SSE + TTS finish after the gesture expires.
    unlockSpeechPlayback();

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
        this.error.set(this.friendlyHttpError(response));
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
          void this.persistThreadTurns([
            { role: 'user', text: q },
            { role: 'assistant', text: last.text },
          ]);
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

  isLastMessage(id: string): boolean {
    return this.messages().at(-1)?.id === id;
  }

  patchMessage(id: string, patch: Partial<ChatMessage>): void {
    this.messages.update((items) => items.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }

  private buildHistoryPayload(): { role: 'user' | 'assistant'; text: string }[] {
    const done = this.messages().filter(
      (m) => (m.role === 'user' && m.text.trim()) || (m.role === 'assistant' && m.done && m.text.trim()),
    );
    return done.slice(-6).map((m) => ({
      role: m.role,
      text: m.text.slice(0, 1500),
    }));
  }

  private friendlyHttpError(response: Response): string {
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

  private appendAssistantToken(id: string, token: string): void {
    this.messages.update((items) =>
      items.map((m) => (m.id === id && m.role === 'assistant' ? { ...m, text: m.text + token } : m)),
    );
  }
}
