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

/** Body of `PATCH /api/trainer`: only what is sent changes */
export type TrainerChanges = {
  trainerSprite?: string;
  cardStyle?: string;
  language?: Language;
};
