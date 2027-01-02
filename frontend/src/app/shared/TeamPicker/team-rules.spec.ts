import { copyOf } from '../../testing/captures';
import { firstChoice, refusalOf, sameItem } from './team-rules';

describe('the rules to choose a team', () => {
  it('says why one cannot go, as the server does', () => {
    expect(refusalOf(copyOf({ level: 10 }), 11)).toBe('tooLow');
    expect(refusalOf(copyOf({ level: 11 }), 11)).toBeNull();
    expect(refusalOf(copyOf({ level: 1 }), null)).toBeNull();
    expect(refusalOf(copyOf({ level: 50, working: true }), 11)).toBe('isWorking');
    const left = copyOf({ level: 50, working: true, atDaycare: true });
    expect(refusalOf(left, 11)).toBe('isAtDaycare');
    expect(refusalOf(copyOf({ level: 50, reserved: true }), 11)).toBe('isReserved');
    // Those of the team fight as in the rest of the battles
    expect(refusalOf(copyOf({ level: 50, reserved: true, teamSlot: 0 }), 11)).toBeNull();
  });

  it('finds the two that hold the same item', () => {
    const team = [
      copyOf({ id: 1, heldItem: null }),
      copyOf({ id: 2, heldItem: 'leftovers' }),
      copyOf({ id: 3, heldItem: null }),
      copyOf({ id: 4, heldItem: 'leftovers' }),
    ];
    expect(sameItem(team)!.map(({ id }) => id)).toEqual([2, 4]);
    expect(sameItem(team.slice(0, 3))).toBeNull();
  });

  it('starts with the last team, or with that of the Box, without those that cannot go', () => {
    const copies = [
      copyOf({ id: 1, level: 20, teamSlot: 1 }),
      copyOf({ id: 2, level: 5, teamSlot: 0 }),
      copyOf({ id: 3, level: 30, teamSlot: 2 }),
      copyOf({ id: 4, level: 40, teamSlot: null }),
    ];
    expect(firstChoice(copies, [4, 2, 99, 1], 11)).toEqual([4, 1]);
    expect(firstChoice(copies, [2, 99], 11)).toEqual([1, 3]);
    expect(firstChoice(copies, [], null)).toEqual([2, 1, 3]);
  });
});
