import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface ChatSource {
  id: string;
  label: string;
  kind: string;
  score?: number;
  channel?: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  cached?: boolean;
  sources?: ChatSource[];
}

@Component({
  selector: 'app-chat-page',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './chat.page.html',
  styleUrl: './chat.page.scss',
})
export class ChatPage {
  readonly question = signal('How does GraphRAG connect skills to projects?');
  readonly messages = signal<ChatMessage[]>([]);
  readonly streaming = signal(false);
  readonly error = signal<string | null>(null);
  readonly rateLimited = signal(false);

  async ask(): Promise<void> {
    const q = this.question().trim();
    if (!q || this.streaming()) {
      return;
    }

    this.error.set(null);
    this.rateLimited.set(false);
    this.messages.update((items) => [...items, { role: 'user', text: q }]);
    this.messages.update((items) => [...items, { role: 'assistant', text: '', sources: [] }]);
    this.streaming.set(true);

    try {
      const response = await fetch('/api/v1/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ question: q }),
      });

      if (response.status === 429) {
        this.rateLimited.set(true);
        this.error.set('Rate limit: max 5 questions per minute per IP.');
        this.messages.update((items) => items.slice(0, -1));
        return;
      }

      if (!response.ok || !response.body) {
        throw new Error(`Chat failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let cached = false;
      let sources: ChatSource[] = [];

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
          const payload = JSON.parse(line.slice(5).trim()) as {
            type: string;
            text?: string;
            cached?: boolean;
            sources?: ChatSource[];
            answer?: string;
          };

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
              this.patchAssistant({ text: payload.answer, cached, sources });
            } else {
              this.patchAssistant({ cached, sources });
            }
          }
        }
      }
    } catch {
      this.error.set('Unable to stream an answer. Is the API running?');
      this.messages.update((items) => {
        const copy = [...items];
        if (copy.at(-1)?.role === 'assistant' && !copy.at(-1)?.text) {
          copy.pop();
        }
        return copy;
      });
    } finally {
      this.streaming.set(false);
    }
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
}
