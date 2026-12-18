import { NICKNAME_MAX, PokemonCopy, TEAM_SIZE } from '../models/capture.model';
import { BOX_SIZE, boxPosition, firstFree, inBoxOrder, takenPositions } from './guest-box';

/** Where a copy that leaves the team goes: a slot of a box */
export type TeamDrop = { box: number; slot: number };

/**
 * The rules of the team, which the API follows for the accounts. The team becomes [copyIds] in
 * that order. Those that leave it go to [to], else to the slot left by one that comes in, else to
 * the first free slot. Null when one of them does not fit in the Boxes, and then nothing changes;
 * the same list when the ids break the rules (too many, repeated or unknown).
 */
export function setTeam(
  copies: PokemonCopy[],
  copyIds: number[],
  to?: TeamDrop,
): PokemonCopy[] | null {
  const byId = new Map(copies.map((copy) => [copy.id, copy]));
  if (
    copyIds.length > TEAM_SIZE ||
    new Set(copyIds).size !== copyIds.length ||
    copyIds.some((id) => !byId.has(id))
  ) {
    return copies;
  }
  const leaving = inBoxOrder(
    copies.filter((copy) => copy.teamSlot !== null && !copyIds.includes(copy.id)),
  );
  const coming = copyIds.map((id) => byId.get(id)!).filter((copy) => copy.teamSlot === null);
  const taken = takenPositions(copies.filter((copy) => !coming.includes(copy)));
  const left = coming.map(boxPosition);
  const places = new Map<number, number>();
  for (const copy of leaving) {
    const wanted = [to ? boxPosition(to) : -1, ...left].find(
      (position) => position >= 0 && !taken.has(position),
    );
    const position = wanted ?? firstFree(taken);
    if (position === null) {
      return null;
    }
    taken.add(position);
    places.set(copy.id, position);
  }
  return inBoxOrder(
    copies.map((copy) => {
      const teamSlot = copyIds.indexOf(copy.id);
      if (teamSlot >= 0) {
        return { ...copy, box: null, slot: null, teamSlot };
      }
      const position = places.get(copy.id);
      return position === undefined
        ? copy
        : {
            ...copy,
            box: Math.floor(position / BOX_SIZE) + 1,
            slot: position % BOX_SIZE,
            teamSlot: null,
          };
    }),
  );
}

/** Trimmed and at most 20 letters; an empty one takes the nickname off */
export function cleanNickname(nickname: string | null): string | null {
  const clean = [...(nickname ?? '').trim()].slice(0, NICKNAME_MAX).join('').trim();
  return clean || null;
}

export function setNickname(
  copies: PokemonCopy[],
  copyId: number,
  nickname: string | null,
): PokemonCopy[] {
  const clean = cleanNickname(nickname);
  return copies.map((copy) => (copy.id === copyId ? { ...copy, nickname: clean } : copy));
}
