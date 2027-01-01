import { Language } from '../i18n/translations';
import { PokemonType } from './pokemon-detail.model';

/**
 * What a character is in the games: `leader`, anyone of a Pokémon League (gym leaders, Elite Four
 * and champions); `npc`, a nameless trainer; `main`, the rest of the characters with a name.
 */
export type TrainerSpriteCategory = 'leader' | 'npc' | 'main';

export type TrainerSprite = {
  /** File name in the Pokémon Showdown trainer sprites */
  id: string;
  category: TrainerSpriteCategory;
  /** Who has to be credited; `null` when the source names nobody */
  artist: string | null;
  /** Cost in the shop; 0 is available to everyone */
  price: number;
};

/** A sprite only the rivals wear: with no price, it is neither sold nor chosen */
export type RivalSprite = Omit<TrainerSprite, 'price'>;

export type RivalRegion = 'kanto' | 'johto' | 'hoenn' | 'sinnoh' | 'unova';

/**
 * Someone of a Pokémon League, and the sprite they are drawn with. `box` is where they are inside
 * that sprite of 80 × 80, left, top, width and height, as the rest is empty
 */
export type LeagueRival = {
  id: string;
  region: RivalRegion;
  name: Record<Language, string>;
  sprite: string;
  box: readonly [left: number, top: number, width: number, height: number];
  /** The texts speak of them as a woman; only told of the Elite Four and the Champions */
  woman?: boolean;
};

/** A gym leader, with the badge they give (1 to 8) and the type of their gym */
export type GymLeader = LeagueRival & { medal: number; type: PokemonType };

/** What it takes to draw someone of a League: without a type, their team is of several */
export type RivalFace = Pick<LeagueRival, 'name' | 'sprite' | 'box' | 'woman'> & {
  type: PokemonType | null;
};

/** A class of nameless trainers. With several sprites, a man's and a woman's; `boxes` are as the `box` of a leader, one per sprite */
export type NpcRival = {
  id: string;
  name: Record<Language, string>;
  sprites: string[];
  boxes: LeagueRival['box'][];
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
  // Only with its upgrade of the shiny token shop
  'iridescent',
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
  // Only with its upgrade of the shiny token shop
  'iridescent',
] as const;
export type ThemeId = (typeof THEME_IDS)[number];
/** The free theme everybody wears until they choose another */
export const DEFAULT_THEME_ID: ThemeId = 'kanto';

/** The theme [id] when it is one of the app; `null` otherwise */
export function asThemeId(id: unknown): ThemeId | null {
  return THEME_IDS.find((theme) => theme === id) ?? null;
}

/** The packs of recorded music and effects, each one a folder of `assets/sound` */
export const SOUND_STYLE_IDS = ['aventura', 'calma', 'neon'] as const;
export type SoundStyleId = (typeof SOUND_STYLE_IDS)[number];
/** The free pack everybody hears until they choose another */
export const DEFAULT_SOUND_STYLE_ID: SoundStyleId = 'aventura';

/** The pack [id] when it is one of the app; `null` otherwise */
export function asSoundStyleId(id: unknown): SoundStyleId | null {
  return SOUND_STYLE_IDS.find((style) => style === id) ?? null;
}

export type SoundStyle = {
  id: SoundStyleId;
  /** Cost in the shop; 0 is available to everyone */
  price: number;
  name: Record<Language, string>;
  description: Record<Language, string>;
};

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
  soundStyle?: SoundStyleId;
  /** Only with an account */
  showLastSeen?: boolean;
};
