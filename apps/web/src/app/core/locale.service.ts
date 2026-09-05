import { Injectable, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';

import en from '../../assets/i18n/en.json';
import th from '../../assets/i18n/th.json';

export type AppLocale = 'en' | 'th';

const STORAGE_KEY = 'ai_portfolio_locale';

type Dict = Record<string, unknown>;

const DICTS: Record<AppLocale, Dict> = {
  en: en as Dict,
  th: th as Dict,
};

@Injectable({ providedIn: 'root' })
export class LocaleService {
  private readonly document = inject(DOCUMENT);
  private readonly _locale = signal<AppLocale>(this.readInitial());

  readonly locale = this._locale.asReadonly();

  constructor() {
    this.applyDocumentLang(this._locale());
  }

  setLocale(next: AppLocale): void {
    if (next === this._locale()) {
      return;
    }
    this._locale.set(next);
    this.applyDocumentLang(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }

  toggleLocale(): void {
    this.setLocale(this._locale() === 'th' ? 'en' : 'th');
  }

  /** BCP-47 tag for SpeechRecognition / speechSynthesis. */
  speechLang(): string {
    return this._locale() === 'th' ? 'th-TH' : 'en-US';
  }

  t(key: string, params?: Record<string, string | number>): string {
    const locale = this._locale();
    const raw = this.lookup(DICTS[locale], key) ?? this.lookup(DICTS.en, key) ?? key;
    if (!params) {
      return raw;
    }
    return raw.replace(/\{\{(\w+)\}\}/g, (_, name: string) =>
      params[name] != null ? String(params[name]) : `{{${name}}}`,
    );
  }

  private lookup(dict: Dict, key: string): string | null {
    const parts = key.split('.');
    let cur: unknown = dict;
    for (const part of parts) {
      if (!cur || typeof cur !== 'object' || !(part in (cur as Dict))) {
        return null;
      }
      cur = (cur as Dict)[part];
    }
    return typeof cur === 'string' ? cur : null;
  }

  private readInitial(): AppLocale {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === 'th' || stored === 'en') {
        return stored;
      }
    } catch {
      /* ignore */
    }
    if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('th')) {
      return 'th';
    }
    return 'en';
  }

  private applyDocumentLang(locale: AppLocale): void {
    this.document.documentElement.lang = locale === 'th' ? 'th' : 'en';
  }
}
