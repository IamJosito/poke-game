import { CandyEvolution } from '../../models/candy.model';
import { PokemonCopy } from '../../models/capture.model';

export const MAX_LEVEL = 100;

/** Why a copy takes no candies now */
export type CandyBlock = 'maxLevel' | 'battle' | 'trading' | 'farm' | 'daycare';

export function candyBlock(copy: PokemonCopy, battling: ReadonlySet<number>): CandyBlock | null {
  if (copy.level >= MAX_LEVEL) {
    return 'maxLevel';
  }
  if (battling.has(copy.id)) {
    return 'battle';
  }
  if (copy.reserved) {
    return 'trading';
  }
  if (copy.working) {
    return copy.atDaycare ? 'daycare' : 'farm';
  }
  return null;
}

/**
 * What that copy may end as on reaching `level`, through every evolution on the way: several when
 * which one it will be is luck, none when it stays as it is
 */
export function evolutionsAt(
  evolutions: readonly CandyEvolution[],
  copyId: number,
  level: number,
): number[] {
  const reached = evolutions.filter(
    (evolution) => evolution.copyId === copyId && evolution.level <= level,
  );
  const passed = new Set(reached.map(({ from }) => from));
  return [...new Set(reached.map(({ pokemonId }) => pokemonId))].filter((id) => !passed.has(id));
}
