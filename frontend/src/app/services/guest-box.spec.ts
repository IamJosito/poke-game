import { PokemonCopy } from '../models/capture.model';
import { copyOf } from '../testing/captures';
import {
  addCopy,
  BOX_COUNT,
  BOX_SIZE,
  boxesOf,
  moveCopies,
  moveCopy,
  protectCopy,
  removeCopies,
  removeCopy,
  sortCopies,
  teamToBoxes,
} from './guest-box';

const copy = (id: number, pokemonId: number, box: number, slot: number): PokemonCopy =>
  copyOf({ id, pokemonId, capturedAt: `2026-12-07T10:00:0${id}.000Z`, box, slot });

const places = (copies: PokemonCopy[]) =>
  copies.map(({ id, pokemonId, box, slot }) => ({ id, pokemonId, box, slot }));

describe('guest Box', () => {
  it('keeps a new copy in the first free slot of the forty Boxes, and none when they are full', () => {
    const copies = [copy(1, 25, 1, 0), copy(2, 4, 1, 2)];

    expect(places(addCopy(copies, copyOf({ id: 3, pokemonId: 7 }))!)).toEqual([
      { id: 1, pokemonId: 25, box: 1, slot: 0 },
      { id: 3, pokemonId: 7, box: 1, slot: 1 },
      { id: 2, pokemonId: 4, box: 1, slot: 2 },
    ]);
    // A legendary Pokémon is kept once
    const legendary = [copy(1, 150, 1, 0)];
    expect(addCopy(legendary, copyOf({ id: 2, pokemonId: 150 }))).toBe(legendary);

    const full = Array.from({ length: BOX_COUNT * BOX_SIZE }, (_, index) =>
      copyOf({
        id: index + 1,
        pokemonId: 25,
        box: Math.floor(index / BOX_SIZE) + 1,
        slot: index % BOX_SIZE,
      }),
    );
    expect(addCopy(full, copyOf({ id: 9999, pokemonId: 7 }))).toBeNull();
  });

  it('moves a copy to a free slot, swaps it with the one in its place or goes to another Box', () => {
    const copies = [copy(1, 25, 1, 0), copy(2, 4, 1, 1), copy(3, 7, 2, 0)];

    expect(places(moveCopy(copies, 1, 1, 5))).toMatchSnapshot('free slot');
    expect(places(moveCopy(copies, 1, 1, 1))).toMatchSnapshot('swapped');
    expect(places(moveCopy(copies, 1, 2, 0))).toMatchSnapshot('another Box');
  });

  it('does not move what does not exist or goes out of the Boxes', () => {
    const copies = [copy(1, 25, 1, 0)];

    expect(moveCopy(copies, 9, 1, 3)).toBe(copies);
    expect(moveCopy(copies, 1, 41, 0)).toBe(copies);
    expect(moveCopy(copies, 1, 0, 0)).toBe(copies);
    expect(moveCopy(copies, 1, 1, BOX_SIZE)).toBe(copies);
    expect(moveCopy(copies, 1, 1, -1)).toBe(copies);
  });

  it('never releases a protected copy, and takes the protection off when asked', () => {
    const copies = protectCopy([copy(1, 25, 1, 0), copy(2, 25, 1, 1), copy(3, 4, 1, 2)], 2, true);

    expect(copies.map((each) => each.protected)).toEqual([false, true, false]);
    expect(removeCopy(copies, 2)).toEqual(copies);
    expect(removeCopies(copies, [1, 2, 3]).map(({ id }) => id)).toEqual([2]);
    expect(protectCopy(copies, 2, false)[1].protected).toBe(false);
  });

  it('moves several copies together to the free slots from a slot on, back to the first one after the last', () => {
    const copies = [
      copy(1, 25, 1, 0),
      copy(2, 4, 1, 28),
      copy(3, 7, 1, 29),
      copy(4, 1, 2, 0),
      copy(5, 1, 2, 5),
    ];

    expect(places(moveCopies(copies, [5, 4], 1, 28)!)).toMatchSnapshot('wrapped');
    expect(places(moveCopies(copies, [2, 3], 1, 27)!)).toMatchSnapshot('own slots count as free');
  });

  it('moves nothing when the copies do not fit or the place does not exist', () => {
    const full = Array.from({ length: BOX_SIZE }, (_, slot) => copy(slot + 1, 25, 1, slot));
    const copies = [...full, copy(99, 4, 2, 0), copy(100, 7, 2, 1)];

    expect(moveCopies(copies, [99, 100], 1, 0)).toBeNull();
    expect(moveCopies(copies, [1, 2], 1, 5)).not.toBeNull();
    expect(moveCopies(copies, [], 1, 0)).toBe(copies);
    expect(moveCopies(copies, [99], 41, 0)).toBe(copies);
    expect(moveCopies(copies, [99], 0, 0)).toBe(copies);
    expect(moveCopies(copies, [99], 1, BOX_SIZE)).toBe(copies);
    expect(moveCopies(copies, [99], 1, -1)).toBe(copies);
  });

  it('sorts one Box by Pokédex number and packs it, or every Box at once', () => {
    const copies = [copy(1, 25, 1, 4), copy(2, 4, 1, 9), copy(3, 7, 2, 3), copy(4, 25, 2, 8)];

    expect(places(sortCopies(copies, 1))).toMatchSnapshot('one Box');
    expect(places(sortCopies(copies, null))).toMatchSnapshot('every Box');
  });

  it('moves the old team to the free slots, in its order', () => {
    const member = (id: number, teamSlot: number) =>
      copyOf({ id, pokemonId: 4, box: null, slot: null, teamSlot });
    const copies = teamToBoxes([member(8, 1), member(9, 0), copy(1, 25, 1, 0), copy(2, 7, 1, 2)]);

    expect(places(copies)).toEqual([
      { id: 1, pokemonId: 25, box: 1, slot: 0 },
      { id: 9, pokemonId: 4, box: 1, slot: 1 },
      { id: 2, pokemonId: 7, box: 1, slot: 2 },
      { id: 8, pokemonId: 4, box: 1, slot: 3 },
    ]);
    expect(copies.every(({ teamSlot }) => teamSlot === null)).toBe(true);
    expect(boxesOf(copies)).toBe(BOX_COUNT);
  });

  it('loses no Pokémon of the old team with every Box full: they go to one more', () => {
    const full = Array.from({ length: BOX_SIZE * BOX_COUNT }, (_, index) =>
      copy(index + 1, 25, Math.floor(index / BOX_SIZE) + 1, index % BOX_SIZE),
    );
    const team = Array.from({ length: 6 }, (_, teamSlot) =>
      copyOf({ id: 5000 + teamSlot, box: null, slot: null, teamSlot }),
    );
    const copies = teamToBoxes([...team, ...full]);

    expect(copies).toHaveLength(full.length + 6);
    expect(copies.slice(-6).map(({ id, box, slot }) => [id, box, slot])).toEqual(
      team.map(({ id }, index) => [id, BOX_COUNT + 1, index]),
    );
    expect(boxesOf(copies)).toBe(BOX_COUNT + 1);
    // Nothing new fits, but they can go to a slot that gets free
    expect(addCopy(copies, copyOf({ pokemonId: 7 }))).toBeNull();
    const room = removeCopy(copies, 1);
    expect(moveCopy(room, 5000, 1, 0)[0].id).toBe(5000);
  });
});
