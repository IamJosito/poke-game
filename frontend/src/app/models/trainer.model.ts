import { Language } from '../i18n/translations';

export type TrainerSprite = {
  /** File name in the Pokémon Showdown trainer sprites */
  id: string;
  /** Who has to be credited; `null` when the source names nobody */
  artist: string | null;
  /** Cost in the shop; 0 is available to everyone */
  price: number;
};

export type CardStyle = {
  id: string;
  price: number;
  artist: string | null;
  name: Record<Language, string>;
  colors: { background: string; accent: string; row: string; ink: string };
};

/** Body of `PATCH /api/trainer`: only what is sent changes */
export type TrainerChanges = {
  trainerSprite?: string;
  cardStyle?: string;
  language?: Language;
};
