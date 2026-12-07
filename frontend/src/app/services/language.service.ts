import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { effect, inject, Injectable, PLATFORM_ID, signal, untracked } from '@angular/core';
import {
  INITIAL_TRANSLATIONS,
  Language,
  STARTUP_ENGLISH,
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
 * renders. Only the texts of the language in use are downloaded; until they arrive, English is
 * shown, and only the texts of the loading screen come with the app.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly document = inject(DOCUMENT);
  private readonly session = inject(SessionStorageService);
  private readonly current = signal<Language>(this.initial());
  readonly language = this.current.asReadonly();

  /** Texts downloaded so far */
  private readonly loaded = signal<Partial<Record<Language, Translations>>>(
    inject(INITIAL_TRANSLATIONS),
  );
  private loading = Promise.resolve();

  constructor() {
    this.document.documentElement.lang = this.current();
    void this.load(this.current());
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
    void this.load(language);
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
        this.texts(),
      );
    if (typeof text !== 'string') {
      return key;
    }
    return text.replace(/\{(\w+)\}/g, (placeholder, name) => String(params[name] ?? placeholder));
  }

  /** Those of the current language, else English, else those of the loading screen */
  private texts(): object {
    const loaded = this.loaded();
    return loaded[this.current()] ?? loaded.en ?? STARTUP_ENGLISH;
  }

  private load(language: Language): Promise<void> {
    if (this.loaded()[language]) {
      return Promise.resolve();
    }
    const request = TRANSLATION_LOADERS[language]()
      .then((texts) => this.loaded.update((all) => ({ ...all, [language]: texts })))
      // Without a connection another language falls back to English
      .catch(() => (language === 'en' ? undefined : this.load('en')));
    this.loading = Promise.all([this.loading, request]).then(() => undefined);
    return request;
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
