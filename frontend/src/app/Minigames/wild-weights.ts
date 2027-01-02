import { Berry, BERRY_WILD } from '../shared/Wallet/berries';
import { captureRates } from '../catalog/species.json';

/** The capture rate of a species of the game, or `null` for any other */
export function captureRateOf(pokemonId: number): number | null {
  return captureRates[pokemonId - 1] ?? null;
}

/** The chance of running away after breaking free, lower with a berry that makes them stay */
export function fleeChanceWith(chance: number, berries: readonly Berry[]): number {
  return berries.some(({ effect }) => effect === 'fewer-escapes')
    ? chance * BERRY_WILD.fleeMultiplier
    : chance;
}
