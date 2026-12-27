import { StatValues } from '../../models/capture.model';
import { PokemonStat } from '../../models/pokemon-detail.model';
import { TRAINING_STATS } from '../../models/training.model';

/** Every stat of a Pokémon has this individual value, as the API works them out */
const IVS = 31;

/** Names the base stats have in PokeAPI, in the order of [TRAINING_STATS] */
const BASE_NAMES: Record<keyof StatValues, string> = {
  hp: 'hp',
  attack: 'attack',
  defense: 'defense',
  specialAttack: 'special-attack',
  specialDefense: 'special-defense',
  speed: 'speed',
};

/**
 * The stats at [level] with the stat [points] (in the order of [TRAINING_STATS]) and the nature
 * that raises [up] and lowers [down]; the same figures the API gives the copy. Without base stats
 * they are 0.
 */
export function statsAt(
  base: readonly PokemonStat[],
  level: number,
  points: readonly number[],
  up: keyof StatValues | null = null,
  down: keyof StatValues | null = null,
): StatValues {
  const stats = {} as StatValues;
  TRAINING_STATS.forEach((key, index) => {
    const value = base.find(({ name }) => name === BASE_NAMES[key])?.value;
    if (value === undefined) {
      stats[key] = 0;
      return;
    }
    const scaled = Math.floor(((2 * value + IVS) * level) / 100);
    if (key === 'hp') {
      // Shedinja, the only one with 1, has a single HP whatever its level and its points
      stats[key] = value === 1 ? 1 : scaled + level + 10 + points[index];
      return;
    }
    // In tenths, so 1.1 and 0.9 are rounded down without the errors of decimals
    const tenths = key === up ? 11 : key === down ? 9 : 10;
    stats[key] = Math.floor(((scaled + 5 + points[index]) * tenths) / 10);
  });
  return stats;
}
