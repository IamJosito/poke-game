import { PokemonType } from '../models/pokemon-detail.model';
import { Berry, BERRY_WILD } from '../shared/Wallet/berries';
import { rarityOf } from './rarity';
import species from './species.json';

const TYPES = new Map<number, PokemonType[]>();
for (const [type, ids] of Object.entries(species.types)) {
  for (const id of ids) {
    TYPES.set(id, [...(TYPES.get(id) ?? []), type as PokemonType]);
  }
}

/** The types of a first generation species, without asking PokeAPI */
export function typesOf(pokemonId: number): readonly PokemonType[] {
  return TYPES.get(pokemonId) ?? [];
}

/** The capture rate of a first generation species, or `null` for any other */
export function captureRateOf(pokemonId: number): number | null {
  return species.captureRates[pokemonId - 1] ?? null;
}

/**
 * How likely a species is to show up next to the others: 1 for all of them, unless the [berry]
 * working favours rarer ones or those of its type.
 */
export function wildWeight(pokemonId: number, berry: Berry | null): number {
  if (berry?.effect === 'higher-rarity') {
    const rate = captureRateOf(pokemonId);
    return rate === null ? 1 : BERRY_WILD.rarityWeights[rarityOf(pokemonId, rate)];
  }
  if (berry?.effect === 'more-of-a-type' && berry.type) {
    return typesOf(pokemonId).includes(berry.type) ? BERRY_WILD.typeWeight : 1;
  }
  return 1;
}

/** One of [pool], each as likely as its [weight] says; `undefined` for an empty pool */
export function pickWeighted<T>(
  pool: readonly T[],
  weight: (item: T) => number,
  random: () => number = Math.random,
): T | undefined {
  const weights = pool.map(weight);
  let left = random() * weights.reduce((total, each) => total + each, 0);
  for (let i = 0; i < pool.length; i++) {
    left -= weights[i];
    if (left < 0) {
      return pool[i];
    }
  }
  return pool.at(-1);
}

/** The chance of running away after breaking free, lower with a berry that makes them stay */
export function fleeChanceWith(chance: number, berry: Berry | null): number {
  return berry?.effect === 'fewer-escapes' ? chance * BERRY_WILD.fleeMultiplier : chance;
}

/** The chance of a shiny, the berry's while one that calls them is working */
export function shinyChanceWith(chance: number, berry: Berry | null): number {
  return berry?.effect === 'more-shinies' ? Math.max(chance, BERRY_WILD.shinyChance) : chance;
}
