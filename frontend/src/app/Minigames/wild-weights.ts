import { Berry, BERRY_WILD } from '../shared/Wallet/berries';
import species from './species.json';

/** The capture rate of a first generation species, or `null` for any other */
export function captureRateOf(pokemonId: number): number | null {
  return species.captureRates[pokemonId - 1] ?? null;
}

/** The chance of running away after breaking free, lower with a berry that makes them stay */
export function fleeChanceWith(chance: number, berry: Berry | null): number {
  return berry?.effect === 'fewer-escapes' ? chance * BERRY_WILD.fleeMultiplier : chance;
}
