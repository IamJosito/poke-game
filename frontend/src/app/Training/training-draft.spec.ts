import { copyOf } from '../testing/captures';
import {
  costOf,
  Draft,
  draftOf,
  isChanged,
  isNewMove,
  isValid,
  newMoves,
  pointsLeft,
  setPoints,
} from './training-draft';

const PRICES = { point: 5, move: 250, nature: 500, ability: 500 };

describe('training draft', () => {
  const copy = copyOf({
    statPoints: { hp: 10, attack: 0, defense: 0, specialAttack: 20, specialDefense: 0, speed: 5 },
    moves: [
      { id: 'tackle', pp: 35 },
      { id: 'growl', pp: 40 },
    ],
  });
  const original = draftOf(copy);

  it('takes the points in the order of the API and fills the four moves', () => {
    expect(original).toEqual({
      points: [10, 0, 0, 20, 0, 5],
      moves: ['tackle', 'growl', null, null],
      nature: 'hardy',
      ability: 'static',
    });
    expect(pointsLeft(original)).toBe(31);
  });

  it('keeps the points of a stat between 0, 32 and what is left', () => {
    expect(setPoints(original, 1, 40).points[1]).toBe(31);
    expect(setPoints(original, 3, 99).points[3]).toBe(32);
    expect(setPoints(original, 0, -4).points[0]).toBe(0);
    expect(pointsLeft(setPoints(original, 1, 31))).toBe(0);
  });

  it('charges each point moved, each new move, the nature and the ability', () => {
    expect(costOf(original, original, PRICES).total).toBe(0);

    const changed: Draft = {
      points: [8, 3, 0, 20, 0, 5],
      // The order of the moves does not matter, but a new move does
      moves: ['growl', 'tackle', 'vine-whip', null],
      nature: 'modest',
      ability: 'static',
    };
    expect(costOf(original, changed, PRICES)).toEqual({
      points: 25,
      moves: 250,
      nature: 500,
      ability: 0,
      total: 775,
    });
    expect(newMoves(original, changed)).toEqual(['vine-whip']);
    expect(isNewMove(original, 'vine-whip')).toBe(true);
    expect(isNewMove(original, 'tackle')).toBe(false);
    expect(isNewMove(original, null)).toBe(false);
    expect(costOf(original, { ...original, ability: 'lightning-rod' }, PRICES).ability).toBe(500);
  });

  it('knows when something changed and when it can be sent', () => {
    expect(isChanged(original, { ...original })).toBe(false);
    expect(isChanged(original, { ...original, moves: ['growl', 'tackle', null, null] })).toBe(true);
    expect(isChanged(original, setPoints(original, 2, 1))).toBe(true);
    expect(isChanged(original, { ...original, nature: 'bold' })).toBe(true);

    expect(isValid(original)).toBe(true);
    expect(isValid({ ...original, moves: [null, null, null, null] })).toBe(false);
    expect(isValid({ ...original, moves: ['tackle', 'tackle', null, null] })).toBe(false);
    expect(isValid({ ...original, points: [32, 32, 32, 0, 0, 0] })).toBe(false);
  });
});
