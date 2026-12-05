import en from './en.json';
import es from './es.json';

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

/** `en.json` sets the shape, so a text missing in another language does not compile */
export const TRANSLATIONS: Record<Language, typeof en> = { en, es };
