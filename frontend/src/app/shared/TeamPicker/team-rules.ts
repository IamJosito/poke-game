import { PokemonCopy, TEAM_SIZE } from '../../models/capture.model';

/** Why a Pokémon cannot be chosen to fight: the reasons the server has, to tell them before */
export type Refusal = 'tooLow' | 'isWorking' | 'isAtDaycare' | 'isReserved';

/** Those already in the team fight even while they work or wait, as in the rest of the battles */
export function refusalOf(copy: PokemonCopy, minLevel: number | null): Refusal | null {
  if (copy.teamSlot === null && copy.working) {
    return copy.atDaycare ? 'isAtDaycare' : 'isWorking';
  }
  if (copy.teamSlot === null && copy.reserved) {
    return 'isReserved';
  }
  return minLevel !== null && copy.level < minLevel ? 'tooLow' : null;
}

/** The first two that hold the same item, which cannot fight together */
export function sameItem(
  team: readonly PokemonCopy[],
): [first: PokemonCopy, second: PokemonCopy] | null {
  for (const [index, copy] of team.entries()) {
    const before = team
      .slice(0, index)
      .find(({ heldItem }) => heldItem && heldItem === copy.heldItem);
    if (before) {
      return [before, copy];
    }
  }
  return null;
}

/** What to start choosing from: the last team, without those that cannot go now, or that of the Box */
export function firstChoice(
  copies: readonly PokemonCopy[],
  last: readonly number[],
  minLevel: number | null,
): number[] {
  const able = new Map(
    copies.filter((copy) => !refusalOf(copy, minLevel)).map((copy) => [copy.id, copy]),
  );
  const again = last.filter((id) => able.has(id)).slice(0, TEAM_SIZE);
  return again.length
    ? again
    : [...able.values()]
        .filter(({ teamSlot }) => teamSlot !== null)
        .sort((a, b) => a.teamSlot! - b.teamSlot!)
        .map(({ id }) => id);
}
