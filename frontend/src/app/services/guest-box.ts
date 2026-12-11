import { PokemonCopy } from '../models/capture.model';

/** How many slots a Box has, the same as in the API */
export const BOX_SIZE = 30;

/** First generation legendary and mythical Pokémon: only one of each can be kept */
const UNIQUE_POKEMON = [144, 145, 146, 150, 151];

/** Order of the Boxes, which is how the API lists the copies */
function inBoxOrder(copies: PokemonCopy[]): PokemonCopy[] {
  return [...copies].sort((a, b) => a.box - b.box || a.slot - b.slot);
}

function lastBox(copies: PokemonCopy[]): number {
  return Math.max(1, ...copies.map(({ box }) => box));
}

/**
 * The rules of the Boxes for a trainer without an account, which the API follows for the ones
 * with one: a copy takes the first free slot, moving to a taken slot swaps, sorting packs.
 */
export function addCopy(
  copies: PokemonCopy[],
  pokemonId: number,
  now: Date,
  shiny = false,
): PokemonCopy[] {
  if (UNIQUE_POKEMON.includes(pokemonId) && copies.some((copy) => copy.pokemonId === pokemonId)) {
    return copies;
  }
  const taken = new Set(copies.map(({ box, slot }) => (box - 1) * BOX_SIZE + slot));
  let position = 0;
  while (taken.has(position)) {
    position++;
  }
  const id = Math.max(0, ...copies.map((copy) => copy.id)) + 1;
  const copy: PokemonCopy = {
    id,
    pokemonId,
    capturedAt: now.toISOString(),
    box: Math.floor(position / BOX_SIZE) + 1,
    slot: position % BOX_SIZE,
    protected: false,
    shiny,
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

export function protectCopy(
  copies: PokemonCopy[],
  copyId: number,
  isProtected: boolean,
): PokemonCopy[] {
  return copies.map((copy) => (copy.id === copyId ? { ...copy, protected: isProtected } : copy));
}

/** The unprotected copy of a species captured last, which is how a species is released */
export function lastCopyOf(copies: PokemonCopy[], pokemonId: number): PokemonCopy | undefined {
  return copies
    .filter((copy) => copy.pokemonId === pokemonId && !copy.protected)
    .reduce<PokemonCopy | undefined>(
      (last, copy) => (!last || copy.id > last.id ? copy : last),
      undefined,
    );
}

/** Puts a copy in a slot of a Box that exists, swapping with the copy that was there */
export function moveCopy(
  copies: PokemonCopy[],
  copyId: number,
  box: number,
  slot: number,
): PokemonCopy[] {
  const current = copies.find(({ id }) => id === copyId);
  if (!current || box < 1 || box > lastBox(copies) || slot < 0 || slot >= BOX_SIZE) {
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
 * Moves several copies together to a Box that exists. They keep the order of the Boxes and take the
 * free slots from [slot] on, going back to the first slot after the last one; the slots of the copies
 * being moved count as free. Null when they do not fit, and then nothing moves.
 */
export function moveCopies(
  copies: PokemonCopy[],
  copyIds: number[],
  box: number,
  slot: number,
): PokemonCopy[] | null {
  const moving = inBoxOrder(copies.filter(({ id }) => copyIds.includes(id)));
  if (!moving.length || box < 1 || box > lastBox(copies) || slot < 0 || slot >= BOX_SIZE) {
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
 * first slot: one Box, or every Box when [box] is null.
 */
export function sortCopies(copies: PokemonCopy[], box: number | null): PokemonCopy[] {
  const sorted = copies
    .filter((copy) => box === null || copy.box === box)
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
