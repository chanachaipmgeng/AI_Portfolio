import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'success';
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private seq = 0;

  show(message: string, options?: { tone?: Toast['tone']; ttl?: number }): void {
    const text = message.trim();
    if (!text) {
      return;
    }
    const id = ++this.seq;
    this.toasts.update((items) => [...items.slice(-2), { id, message: text, tone: options?.tone ?? 'info' }]);
    const timer = setTimeout(() => this.dismiss(id), options?.ttl ?? 2800);
    this.timers.set(id, timer);
  }

  dismiss(id: number): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
    }
    this.timers.delete(id);
    this.toasts.update((items) => items.filter((item) => item.id !== id));
  }
}
