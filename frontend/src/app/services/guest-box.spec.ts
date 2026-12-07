import { PokemonCopy } from '../models/capture.model';
import { addCopy, BOX_SIZE, lastCopyOf, moveCopy, removeCopy, sortCopies } from './guest-box';

const NOW = new Date('2026-12-07T10:00:00.000Z');

const copy = (id: number, pokemonId: number, box: number, slot: number): PokemonCopy => ({
  id,
  pokemonId,
  capturedAt: `2026-12-07T10:00:0${id}.000Z`,
  box,
  slot,
});

const places = (copies: PokemonCopy[]) =>
  copies.map(({ id, pokemonId, box, slot }) => ({ id, pokemonId, box, slot }));

describe('guest Box', () => {
  it('puts every capture in the first free slot and starts the next Box when one is full', () => {
    let copies: PokemonCopy[] = [];
    for (let index = 0; index < BOX_SIZE + 1; index++) {
      copies = addCopy(copies, 25, NOW);
    }

    expect(copies[0]).toEqual({
      id: 1,
      pokemonId: 25,
      capturedAt: NOW.toISOString(),
      box: 1,
      slot: 0,
    });
    expect(copies.at(-1)).toMatchObject({ id: BOX_SIZE + 1, box: 2, slot: 0 });

    const released = removeCopy(copies, 3);
    expect(addCopy(released, 4, NOW).find(({ pokemonId }) => pokemonId === 4)).toMatchObject({
      box: 1,
      slot: 2,
    });
  });

  it('keeps legendary Pokémon unique', () => {
    const once = addCopy([], 150, NOW);

    expect(addCopy(once, 150, NOW)).toBe(once);
    expect(addCopy(once, 151, NOW)).toHaveLength(2);
  });

  it('finds the copy of a species captured last', () => {
    const copies = [copy(1, 25, 1, 0), copy(5, 25, 1, 1), copy(3, 4, 1, 2)];

    expect(lastCopyOf(copies, 25)?.id).toBe(5);
    expect(lastCopyOf(copies, 7)).toBeUndefined();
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
    expect(moveCopy(copies, 1, 2, 0)).toBe(copies);
    expect(moveCopy(copies, 1, 0, 0)).toBe(copies);
    expect(moveCopy(copies, 1, 1, BOX_SIZE)).toBe(copies);
    expect(moveCopy(copies, 1, 1, -1)).toBe(copies);
  });

  it('sorts one Box by Pokédex number and packs it, or every Box at once', () => {
    const copies = [copy(1, 25, 1, 4), copy(2, 4, 1, 9), copy(3, 7, 2, 3), copy(4, 25, 2, 8)];

    expect(places(sortCopies(copies, 1))).toMatchSnapshot('one Box');
    expect(places(sortCopies(copies, null))).toMatchSnapshot('every Box');
  });
});
