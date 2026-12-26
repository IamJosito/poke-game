import { PokemonCopy } from '../models/capture.model';

/** How many slots a Box has, the same as in the API */
export const BOX_SIZE = 30;
/** How many Boxes there are, the same as in the API */
export const BOX_COUNT = 40;

/** First generation legendary and mythical Pokémon: only one of each can be kept */
const UNIQUE_POKEMON = [144, 145, 146, 150, 151];

/** Place of a copy in the Boxes counting from the first slot of the first one; -1 in the team */
export function boxPosition({ box, slot }: Pick<PokemonCopy, 'box' | 'slot'>): number {
  return box === null || slot === null ? -1 : (box - 1) * BOX_SIZE + slot;
}

/** Order of the API: the team in its order first, then the order of the Boxes */
export function inBoxOrder(copies: PokemonCopy[]): PokemonCopy[] {
  return [...copies].sort(
    (a, b) => (a.teamSlot ?? 9) - (b.teamSlot ?? 9) || boxPosition(a) - boxPosition(b),
  );
}

/** The first slot of the Boxes not in [taken] */
function firstOutOf(taken: ReadonlySet<number>): number {
  let position = 0;
  while (taken.has(position)) {
    position++;
  }
  return position;
}

/** The first free slot of the Boxes, or null when every Box is full */
export function firstFree(taken: ReadonlySet<number>): number | null {
  const position = firstOutOf(taken);
  return position < BOX_SIZE * BOX_COUNT ? position : null;
}

/** The slots of the Boxes that have a copy */
export function takenPositions(copies: PokemonCopy[]): Set<number> {
  return new Set(copies.map(boxPosition).filter((position) => position >= 0));
}

/**
 * The rules of the Boxes for a trainer without an account, which the API follows for the ones
 * with one: a copy takes the first free slot, moving to a taken slot swaps, sorting packs.
 *
 * Keeps a copy the server made, giving it its id and slot here. Null when every Box is full.
 */
export function addCopy(copies: PokemonCopy[], made: PokemonCopy): PokemonCopy[] | null {
  const { pokemonId } = made;
  if (UNIQUE_POKEMON.includes(pokemonId) && copies.some((copy) => copy.pokemonId === pokemonId)) {
    return copies;
  }
  const position = firstFree(takenPositions(copies));
  if (position === null) {
    return null;
  }
  const copy: PokemonCopy = {
    ...made,
    id: Math.max(0, ...copies.map((other) => other.id)) + 1,
    box: Math.floor(position / BOX_SIZE) + 1,
    slot: position % BOX_SIZE,
    teamSlot: null,
  };
  return inBoxOrder([...copies, copy]);
}

/** Protected copies stay */
export function removeCopy(copies: PokemonCopy[], copyId: number): PokemonCopy[] {
  return removeCopies(copies, [copyId]);
}

/** Protected copies stay */
export function removeCopies(copies: PokemonCopy[], copyIds: number[]): PokemonCopy[] {
  return copies.filter(({ id, protected: kept }) => kept || !copyIds.includes(id));
}

/**
 * Visitors had a team once: its copies go to the first free slots, and to a Box more than there are
 * when every one is full, so none is lost.
 */
export function teamToBoxes(copies: PokemonCopy[]): PokemonCopy[] {
  const taken = takenPositions(copies);
  return inBoxOrder(
    inBoxOrder(copies).map((copy) => {
      if (copy.teamSlot === null) {
        return copy;
      }
      const position = firstOutOf(taken);
      taken.add(position);
      return {
        ...copy,
        box: Math.floor(position / BOX_SIZE) + 1,
        slot: position % BOX_SIZE,
        teamSlot: null,
      };
    }),
  );
}

/** How many Boxes a visitor has: one more while it keeps what came from their old team */
export function boxesOf(copies: PokemonCopy[]): number {
  return copies.reduce((most, { box }) => Math.max(most, box ?? 0), BOX_COUNT);
}

export function protectCopy(
  copies: PokemonCopy[],
  copyId: number,
  isProtected: boolean,
): PokemonCopy[] {
  return copies.map((copy) => (copy.id === copyId ? { ...copy, protected: isProtected } : copy));
}

/** Puts a copy of the Boxes in a slot of a Box that exists, swapping with the copy that was there */
export function moveCopy(
  copies: PokemonCopy[],
  copyId: number,
  box: number,
  slot: number,
): PokemonCopy[] {
  const current = copies.find(({ id }) => id === copyId);
  const outside = box < 1 || box > BOX_COUNT || slot < 0 || slot >= BOX_SIZE;
  if (!current || current.box === null || outside) {
    return copies;
  }
  const occupant = copies.find((other) => other.box === box && other.slot === slot);
  return inBoxOrder(
    copies.map((copy) => {
      if (copy.id === copyId) {
        return { ...copy, box, slot };
      }
      return copy.id === occupant?.id ? { ...copy, box: current.box, slot: current.slot } : copy;
    }),
  );
}

/**
 * Moves several copies of the Boxes together to a Box that exists. They keep the order of the
 * Boxes and take the free slots from [slot] on, going back to the first slot after the last one;
 * the slots of the copies being moved count as free. Null when they do not fit, and then nothing
 * moves.
 */
export function moveCopies(
  copies: PokemonCopy[],
  copyIds: number[],
  box: number,
  slot: number,
): PokemonCopy[] | null {
  const moving = inBoxOrder(
    copies.filter(({ id, teamSlot }) => teamSlot === null && copyIds.includes(id)),
  );
  if (!moving.length || box < 1 || box > BOX_COUNT || slot < 0 || slot >= BOX_SIZE) {
    return copies;
  }
  const taken = new Set(
    copies
      .filter((copy) => copy.box === box && !copyIds.includes(copy.id))
      .map((copy) => copy.slot),
  );
  const free = Array.from({ length: BOX_SIZE }, (_, step) => (slot + step) % BOX_SIZE).filter(
    (target) => !taken.has(target),
  );
  if (free.length < moving.length) {
    return null;
  }
  const placed = new Map(moving.map((copy, index) => [copy.id, free[index]]));
  return inBoxOrder(
    copies.map((copy) =>
      placed.has(copy.id) ? { ...copy, box, slot: placed.get(copy.id)! } : copy,
    ),
  );
}

/**
 * Sorts by Pokédex number, the older capture first among the same species, and packs from the
 * first slot: one Box, or every Box when [box] is null. The team stays as it is.
 */
export function sortCopies(copies: PokemonCopy[], box: number | null): PokemonCopy[] {
  const sorted = copies
    .filter((copy) => copy.teamSlot === null && (box === null || copy.box === box))
    .sort(
      (a, b) =>
        a.pokemonId - b.pokemonId || a.capturedAt.localeCompare(b.capturedAt) || a.id - b.id,
    );
  const placed = new Map(
    sorted.map((copy, index) => [
      copy.id,
      box === null
        ? { box: Math.floor(index / BOX_SIZE) + 1, slot: index % BOX_SIZE }
        : { box, slot: index },
    ]),
  );
  return inBoxOrder(copies.map((copy) => ({ ...copy, ...placed.get(copy.id) })));
}
