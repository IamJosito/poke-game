import { boardOf } from '../../testing/mine';
import { cellsOf, dig, isOver, isUnearthed } from './board';

describe('mine board', () => {
  it('takes a layer from the cross of the cell, without leaving the rock', () => {
    const board = dig(boardOf(), 1);

    expect(board.hardness).toEqual([0, 1, 2, 1, 1, 0, 1, 1]);
    expect(board.clicks).toBe(1);
    expect(dig(board, 7).hardness).toEqual([0, 1, 2, 0, 1, 0, 0, 0]);
  });

  it('knows when a whole mineral is out', () => {
    const board = boardOf({ hardness: [0, 0, 1, 1, 0, 1, 1, 1] });
    const wide = { itemId: 'copper', x: 0, y: 0, width: 2, height: 2 };

    expect(cellsOf(board, wide)).toEqual([0, 1, 4, 5]);
    expect(isUnearthed(board, wide)).toBe(false);
    expect(isUnearthed(board, board.minerals[0])).toBe(true);
  });

  it('is over with the last hit or with everything out', () => {
    expect(isOver(boardOf())).toBe(false);
    expect(isOver(boardOf({ clicks: 3 }))).toBe(true);
    expect(isOver(boardOf({ hardness: [0, 0, 3, 3, 3, 3, 3, 3] }))).toBe(true);
  });
});
