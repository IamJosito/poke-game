import { PokemonType } from '../../models/pokemon-detail.model';
import { Rarity } from '../../Minigames/rarity';
import config from './berries.json';

/** What a berry does while it is active */
export type BerryEffect =
  'fewer-escapes' | 'higher-rarity' | 'more-money' | 'more-shinies' | 'more-of-a-type';

/** A berry of the shop, by its PokeAPI item name; a type berry says the type it calls */
export type Berry = { id: string; price: number; effect: BerryEffect; type?: PokemonType };

/**
 * The berries the shop sells, in its order. The server has the same ids and prices, charges for
 * them and keeps the one working; how much each one weighs in the wild is only applied here.
 */
export const BERRIES: readonly Berry[] = config.berries as Berry[];

/** Milliseconds a berry works once it is used */
export const BERRY_DURATION_MS = config.durationSeconds * 1000;

/** What a Meloc berry adds to a story capture, which the server pays */
export const MONEY_BONUS_PERCENT = config.moneyBonusPercent;

/** How much the berries change the wild */
export const BERRY_WILD = config.wild as {
  /** What the chance of running away is multiplied by */
  fleeMultiplier: number;
  /** How likely each rarity is next to a common one */
  rarityWeights: Record<Rarity, number>;
  /** Chance of a shiny instead of the usual one */
  shinyChance: number;
  /** How likely a Pokémon of the berry's type is next to any other */
  typeWeight: number;
};

const BY_ID = new Map(BERRIES.map((berry) => [berry.id, berry]));

/** The berry with that item name, or `null` when the shop does not sell it */
export function berryOf(id: string): Berry | null {
  return BY_ID.get(id) ?? null;
}

const SPRITES_URL = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items';

export function berrySpriteUrl(id: string): string {
  return `${SPRITES_URL}/${id}.png`;
}
