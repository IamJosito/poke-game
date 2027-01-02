import type en from '../i18n/en.json';
import { PokemonType } from './pokemon-detail.model';
import { ReputationTier } from './reputation.model';

/** The names of the zones in the texts, which are also the ones of their scenes */
export type ZoneId = keyof (typeof en)['zoneNames'];

/** How hard the trainers of a zone play, with the names of the API */
export type ZoneDifficulty = keyof (typeof en)['zoneDifficulties'];

/** Where the wild Pokémon and the trainers are fought */
export type BattleZone = {
  id: ZoneId;
  number: number;
  minLevel: number;
  maxLevel: number;
  /** The level of reputation it opens at; it never closes again */
  reputation: number;
  /** The types that come out twice as often */
  types: PokemonType[];
  /** Whether legendary Pokémon come out */
  legendaries: boolean;
  open: boolean;
  /** Opened since the trainer last looked at the zones */
  isNew: boolean;
  difficulty: ZoneDifficulty;
  /** The most Pokémon a trainer of the zone brings */
  maxPokemon: number;
  /** Their classes, by the ids of `Trainer/catalog/rivals.ts` */
  trainers: string[];
};

/** The answer of `GET /api/battles/zones` */
export type BattleZones = {
  reputationLevel: number;
  /** Trainers beaten in a row */
  streak: number;
  /** The percentage of extra money the streak gives now */
  streakBonus: number;
  /** What the reputation is multiplied by with that streak, in tenths */
  reputationMultiplier: number;
  reputationTiers: ReputationTier[];
  /** How far the multiplier of the captures and of the Arcade goes, past its tiers */
  maxReputationMultiplier: number;
  zones: BattleZone[];
  /** The type of the lure of each zone that has one; only with the «lure» upgrade */
  lures?: Partial<Record<ZoneId, PokemonType>>;
  /** The uses of the whistle left today; only with the «old whistle» upgrade */
  whistlesLeft?: number;
};
