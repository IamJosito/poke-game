import { PokemonCopy } from '../models/capture.model';
import { copyOf } from '../testing/captures';
import { addCopy, BOX_COUNT, BOX_SIZE, removeCopies, sortCopies } from './guest-box';
import { cleanNickname, setNickname, setTeam } from './guest-team';

const inBox = (id: number, box: number, slot: number, pokemonId = 25): PokemonCopy =>
  copyOf({ id, pokemonId, capturedAt: `2026-12-07T10:00:0${id}.000Z`, box, slot });

const inTeam = (id: number, teamSlot: number, pokemonId = 25): PokemonCopy =>
  copyOf({ id, pokemonId, box: null, slot: null, teamSlot });

const places = (copies: PokemonCopy[] | null) =>
  copies?.map(({ id, box, slot, teamSlot }) => ({ id, box, slot, teamSlot }));

describe('guest team', () => {
  it('takes copies out of the Boxes in the order given, the first ones fighting first', () => {
    const copies = [inBox(1, 1, 0), inBox(2, 1, 1), inBox(3, 2, 4)];

    expect(places(setTeam(copies, [3, 1]))).toMatchSnapshot();
  });

  it('reorders the team, and the copy that leaves goes where the one that came in was', () => {
    const copies = [inTeam(1, 0), inTeam(2, 1), inBox(3, 1, 7)];

    expect(places(setTeam(copies, [2, 1]))).toEqual([
      { id: 2, box: null, slot: null, teamSlot: 0 },
      { id: 1, box: null, slot: null, teamSlot: 1 },
      { id: 3, box: 1, slot: 7, teamSlot: null },
    ]);
    // Copy 3 takes the place of copy 2, which goes to the slot copy 3 left
    expect(places(setTeam(copies, [1, 3]))).toEqual([
      { id: 1, box: null, slot: null, teamSlot: 0 },
      { id: 3, box: null, slot: null, teamSlot: 1 },
      { id: 2, box: 1, slot: 7, teamSlot: null },
    ]);
  });

  it('sends the ones that leave to the slot they were dropped on, else to the first free one', () => {
    const copies = [inTeam(1, 0), inTeam(2, 1), inBox(3, 1, 0)];

    expect(places(setTeam(copies, [2], { box: 3, slot: 5 }))).toEqual([
      { id: 2, box: null, slot: null, teamSlot: 0 },
      { id: 3, box: 1, slot: 0, teamSlot: null },
      { id: 1, box: 3, slot: 5, teamSlot: null },
    ]);
    expect(places(setTeam(copies, []))).toEqual([
      { id: 3, box: 1, slot: 0, teamSlot: null },
      { id: 1, box: 1, slot: 1, teamSlot: null },
      { id: 2, box: 1, slot: 2, teamSlot: null },
    ]);
  });

  it('changes nothing when the rules are broken or the Boxes have no room', () => {
    const copies = [inTeam(1, 0), ...[2, 3, 4, 5, 6, 7].map((id) => inBox(id, 1, id))];

    expect(setTeam(copies, [1, 2, 3, 4, 5, 6, 7])).toBe(copies);
    expect(setTeam(copies, [1, 1])).toBe(copies);
    expect(setTeam(copies, [99])).toBe(copies);

    const full = Array.from({ length: BOX_COUNT * BOX_SIZE }, (_, index) =>
      inBox(index + 2, Math.floor(index / BOX_SIZE) + 1, index % BOX_SIZE),
    );
    expect(setTeam([inTeam(1, 0), ...full], [])).toBeNull();
  });

  it('keeps the team out of the slots, the sorting and the new captures, and closes its gaps', () => {
    const copies = [inTeam(1, 0, 150), inTeam(2, 1, 4), inBox(3, 1, 4, 7), inBox(4, 1, 2, 1)];

    expect(places(sortCopies(copies, null))).toEqual([
      { id: 1, box: null, slot: null, teamSlot: 0 },
      { id: 2, box: null, slot: null, teamSlot: 1 },
      { id: 4, box: 1, slot: 0, teamSlot: null },
      { id: 3, box: 1, slot: 1, teamSlot: null },
    ]);
    expect(places(addCopy(copies, copyOf({ pokemonId: 10 })))?.[2]).toEqual({
      id: 5,
      box: 1,
      slot: 0,
      teamSlot: null,
    });
    expect(places(removeCopies(copies, [1]))?.slice(0, 1)).toEqual([
      { id: 2, box: null, slot: null, teamSlot: 0 },
    ]);
  });

  it('gives a copy a nickname of up to 20 letters, and an empty one takes it off', () => {
    const copies = [inBox(1, 1, 0), inBox(2, 1, 1)];

    expect(setNickname(copies, 1, '  Sparky  ').map(({ nickname }) => nickname)).toEqual([
      'Sparky',
      null,
    ]);
    expect(cleanNickname('A'.repeat(25))).toBe('A'.repeat(20));
    expect(cleanNickname('   ')).toBeNull();
    expect(cleanNickname(null)).toBeNull();
  });
});
