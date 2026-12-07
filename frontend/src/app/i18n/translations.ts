import en from './en.json';

type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Paths<T[K]>}`;
}[keyof T & string];

/** Dotted path of a text in the JSON files, e.g. `common.retry` */
export type TranslationKey = Paths<typeof en>;

/** Values for the `{placeholders}` of a text */
export type TranslationParams = Record<string, string | number>;

export const LANGUAGES = [
  { code: 'es', name: 'Español' },
  { code: 'en', name: 'English' },
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];

export type Translations = typeof en;

/** English is what the server renders, so it comes with the app */
export const ENGLISH: Translations = en;

/**
 * The texts of each language. Only English is in the initial bundle: the others are downloaded
 * when they are used. `en.json` sets the shape, so a text missing in another language does not
 * compile.
 */
export const TRANSLATION_LOADERS: Record<Language, () => Promise<Translations>> = {
  en: async () => en,
  es: () => import('./es.json').then((module) => module.default),
};
