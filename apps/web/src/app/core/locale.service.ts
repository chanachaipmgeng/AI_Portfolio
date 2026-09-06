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
    this.ensureLocaleFonts(this._locale());
  }

  setLocale(next: AppLocale): void {
    if (next === this._locale()) {
      return;
    }
    this._locale.set(next);
    this.applyDocumentLang(next);
    this.ensureLocaleFonts(next);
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
    return this.tIn(this._locale(), key, params);
  }

  /** Translate a key for an explicit locale (defaults / comparisons). */
  tIn(locale: AppLocale, key: string, params?: Record<string, string | number>): string {
    const raw = this.lookupString(DICTS[locale], key) ?? this.lookupString(DICTS.en, key) ?? key;
    if (!params) {
      return raw;
    }
    return raw.replace(/\{\{(\w+)\}\}/g, (_, name: string) =>
      params[name] != null ? String(params[name]) : `{{${name}}}`,
    );
  }

  /** String list from i18n (e.g. suggested prompt chips). */
  list(key: string): string[] {
    const locale = this._locale();
    const raw = this.lookupValue(DICTS[locale], key) ?? this.lookupValue(DICTS.en, key);
    if (!Array.isArray(raw)) {
      return [];
    }
    return raw.filter((item): item is string => typeof item === 'string');
  }

  private lookupString(dict: Dict, key: string): string | null {
    const cur = this.lookupValue(dict, key);
    return typeof cur === 'string' ? cur : null;
  }

  private lookupValue(dict: Dict, key: string): unknown {
    const parts = key.split('.');
    let cur: unknown = dict;
    for (const part of parts) {
      if (!cur || typeof cur !== 'object' || !(part in (cur as Dict))) {
        return null;
      }
      cur = (cur as Dict)[part];
    }
    return cur;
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

  /** Load Noto Sans Thai only when needed — keeps EN first paint lighter (CWV). */
  private ensureLocaleFonts(locale: AppLocale): void {
    if (locale !== 'th') {
      return;
    }
    if (this.document.getElementById('font-noto-sans-thai')) {
      return;
    }
    const link = this.document.createElement('link');
    link.id = 'font-noto-sans-thai';
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600&display=swap';
    this.document.head.appendChild(link);
  }
}
