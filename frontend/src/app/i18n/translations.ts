import { InjectionToken } from '@angular/core';
import type en from './en.json';
import startupEnglish from './startup.en.json';

/** Every text: those of the loading screen, then the rest */
export type Translations = typeof startupEnglish & typeof en;

type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Paths<T[K]>}`;
}[keyof T & string];

/** Dotted path of a text in the JSON files, e.g. `common.retry` */
export type TranslationKey = Paths<Translations>;

/** Values for the `{placeholders}` of a text */
export type TranslationParams = Record<string, string | number>;

export const LANGUAGES = [
  { code: 'es', name: 'Español' },
  { code: 'en', name: 'English' },
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];

/**
 * The English texts of the loading screen, which is what the server renders: the only texts in
 * the initial bundle. The rest arrive while that screen is up.
 */
export const STARTUP_ENGLISH = startupEnglish;

/**
 * The texts of each language, downloaded when they are used. `startup.en.json` and `en.json` set
 * the shape, so a text missing in another language does not compile.
 */
export const TRANSLATION_LOADERS: Record<Language, () => Promise<Translations>> = {
  en: () => import('./en.json').then((module) => ({ ...startupEnglish, ...module.default })),
  es: () =>
    Promise.all([import('./startup.es.json'), import('./es.json')]).then(([startup, rest]) => ({
      ...startup.default,
      ...rest.default,
    })),
};

/** Texts there from the start, without a download; the tests give every English text here */
export const INITIAL_TRANSLATIONS = new InjectionToken<Partial<Record<Language, Translations>>>(
  'INITIAL_TRANSLATIONS',
  { providedIn: 'root', factory: () => ({}) },
);
