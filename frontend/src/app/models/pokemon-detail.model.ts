import type en from '../i18n/en.json';
import { Language, TranslationKey } from '../i18n/translations';

/** A text in every language of the app */
export type LocalizedText = Record<Language, string>;

export type PokemonType = keyof (typeof en)['types'];

export type StatName = keyof (typeof en)['stats'];

export type PokemonStat = { name: StatName; value: number };

export type PokemonAbility = { name: LocalizedText; hidden: boolean };

export type SpriteGeneration = keyof (typeof en)['generations'];

/** Images of a Pokémon in one game; the missing ones are `null` */
export type SpriteSet = {
  game: TranslationKey;
  generation: SpriteGeneration;
  /** Pixel art keeps its hard edges when it is enlarged */
  pixelated: boolean;
  normal: string;
  shiny: string | null;
  /** Only the Pokémon whose female looks different have these */
  female: string | null;
  femaleShiny: string | null;
};

export type PokemonDetail = {
  id: number;
  types: PokemonType[];
  genus: LocalizedText;
  description: LocalizedText;
  heightMeters: number;
  weightKilograms: number;
  abilities: PokemonAbility[];
  stats: PokemonStat[];
  /** Chance of being female, from 0 to 1; `null` for genderless Pokémon */
  femaleRatio: number | null;
  captureRate: number;
  /** Pokédex numbers of the family, without those not in the game, one list per evolution stage */
  evolutionStages: number[][];
  sprites: SpriteSet[];
};
