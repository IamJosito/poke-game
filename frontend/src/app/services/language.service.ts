import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { Language, TranslationKey, TranslationParams, TRANSLATIONS } from '../i18n/translations';

export const LANGUAGE_STORAGE_KEY = 'pokegame.language';

/**
 * Language of the app: the one chosen in a previous visit or, without it, the one of the
 * browser. The server knows neither, so prerendered pages are in English.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly document = inject(DOCUMENT);
  private readonly current = signal<Language>(this.initial());
  readonly language = this.current.asReadonly();

  constructor() {
    this.document.documentElement.lang = this.current();
  }

  use(language: Language): void {
    this.current.set(language);
    this.document.documentElement.lang = language;
    if (this.isBrowser) {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    }
  }

  /** Reads a signal, so whatever shows the text follows the language changes */
  translate(key: TranslationKey, params: TranslationParams = {}): string {
    const text = key
      .split('.')
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        TRANSLATIONS[this.current()],
      );
    if (typeof text !== 'string') {
      return key;
    }
    return text.replace(/\{(\w+)\}/g, (placeholder, name) => String(params[name] ?? placeholder));
  }

  private initial(): Language {
    if (!this.isBrowser) {
      return 'en';
    }
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (stored === 'es' || stored === 'en') {
      return stored;
    }
    return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
  }
}
