import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { effect, inject, Injectable, PLATFORM_ID, signal, untracked } from '@angular/core';
import {
  ENGLISH,
  Language,
  TRANSLATION_LOADERS,
  TranslationKey,
  TranslationParams,
  Translations,
  LANGUAGES,
} from '../i18n/translations';
import { SessionStorageService } from './session-storage.service';

export const LANGUAGE_STORAGE_KEY = 'pokegame.language';

/** The code when it is one of the languages of the app */
function asLanguage(code: unknown): Language | null {
  return LANGUAGES.find((language) => language.code === code)?.code ?? null;
}

/**
 * Language of the app: the one the logged in user chose, kept with their account; without a
 * session, the one chosen in this browser; and English otherwise, which is also what the server
 * renders. Only the texts of the language in use are downloaded.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly document = inject(DOCUMENT);
  private readonly session = inject(SessionStorageService);
  private readonly current = signal<Language>(this.initial());
  readonly language = this.current.asReadonly();

  /** Texts downloaded so far; until those of the current language arrive, English is shown */
  private readonly loaded = signal<Partial<Record<Language, Translations>>>({ en: ENGLISH });
  private loading = Promise.resolve();

  constructor() {
    this.document.documentElement.lang = this.current();
    this.load(this.current());
    // Logging in, or another device changing it, brings the language of the account
    effect(() => {
      const chosen = asLanguage(this.session.user()?.language);
      untracked(() => {
        if (chosen && chosen !== this.current()) {
          this.use(chosen);
        }
      });
    });
  }

  use(language: Language): void {
    this.current.set(language);
    this.document.documentElement.lang = language;
    this.load(language);
    if (this.isBrowser) {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    }
  }

  /** Resolves once the texts of the languages asked for so far have arrived, or failed to */
  ready(): Promise<void> {
    return this.loading;
  }

  /** Reads a signal, so whatever shows the text follows the language changes */
  translate(key: TranslationKey, params: TranslationParams = {}): string {
    const text = key
      .split('.')
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        this.loaded()[this.current()] ?? ENGLISH,
      );
    if (typeof text !== 'string') {
      return key;
    }
    return text.replace(/\{(\w+)\}/g, (placeholder, name) => String(params[name] ?? placeholder));
  }

  private load(language: Language): void {
    if (this.loaded()[language]) {
      return;
    }
    // Without a connection the texts stay in English
    const request = TRANSLATION_LOADERS[language]()
      .then((texts) => this.loaded.update((all) => ({ ...all, [language]: texts })))
      .catch(() => undefined);
    this.loading = Promise.all([this.loading, request]).then(() => undefined);
  }

  private initial(): Language {
    if (!this.isBrowser) {
      return 'en';
    }
    return (
      asLanguage(this.session.user()?.language) ??
      asLanguage(localStorage.getItem(LANGUAGE_STORAGE_KEY)) ??
      'en'
    );
  }
}
