import { Language } from '../i18n/translations';

export type TrainerSprite = {
  /** File name in the Pokémon Showdown trainer sprites */
  id: string;
  /** Who has to be credited; `null` when the source names nobody */
  artist: string | null;
  /** Cost in the shop; 0 is available to everyone */
  price: number;
};

/** The designs of the trainer card, each one drawn by its own component */
export const CARD_LAYOUTS = [
  'classic',
  'journal',
  'passport',
  'pixel',
  'league-pass',
  'hologram',
  'collector',
] as const;
export type CardLayout = (typeof CARD_LAYOUTS)[number];

export type CardStyle = {
  id: string;
  price: number;
  artist: string | null;
  /** Which design draws it */
  layout: CardLayout;
  name: Record<Language, string>;
};

/** The colour themes of the app, each one a `data-theme` of the styles */
export const THEME_IDS = [
  'kanto',
  'lavender',
  'forest',
  'cerulean',
  'cinnabar',
  'league',
  'fuchsia',
  'saffron',
  'safari',
  'rocket',
] as const;
export type ThemeId = (typeof THEME_IDS)[number];
/** The free theme everybody wears until they choose another */
export const DEFAULT_THEME_ID: ThemeId = 'kanto';

/** The theme [id] when it is one of the app; `null` otherwise */
export function asThemeId(id: unknown): ThemeId | null {
  return THEME_IDS.find((theme) => theme === id) ?? null;
}

export type Theme = {
  id: ThemeId;
  /** Cost in the shop; 0 is available to everyone */
  price: number;
  name: Record<Language, string>;
};

/** Body of `PATCH /api/trainer`: only what is sent changes */
export type TrainerChanges = {
  trainerSprite?: string;
  cardStyle?: string;
  language?: Language;
  theme?: ThemeId;
};
