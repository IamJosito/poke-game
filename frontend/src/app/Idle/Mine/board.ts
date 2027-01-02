import { Board, Mineral } from '../../models/mine.model';

/**
 * The rules of a hit, the same as in the server: they let the rock answer at once, while the
 * server keeps the expedition and decides what is won
 */

export function cellsOf({ columns }: Board, { x, y, width, height }: Mineral): number[] {
  return Array.from(
    { length: width * height },
    (_, index) => (y + Math.floor(index / width)) * columns + x + (index % width),
  );
}

export function isUnearthed(board: Board, mineral: Mineral): boolean {
  return cellsOf(board, mineral).every((cell) => board.hardness[cell] === 0);
}

/** A hit takes a layer from the cell and the ones above, below, left and right of it */
export function dig(board: Board, cell: number): Board {
  const { columns, rows } = board;
  const x = cell % columns;
  const y = Math.floor(cell / columns);
  const hardness = [...board.hardness];
  for (const [column, row] of [
    [x, y],
    [x, y - 1],
    [x, y + 1],
    [x - 1, y],
    [x + 1, y],
  ]) {
    const hit = row * columns + column;
    if (column >= 0 && column < columns && row >= 0 && row < rows && hardness[hit] > 0) {
      hardness[hit]--;
    }
  }
  return { ...board, hardness, clicks: board.clicks + 1 };
}

/** No more hits: the mine is down or there is nothing left to unearth */
export function isOver(board: Board): boolean {
  return (
    board.clicks >= board.maxClicks ||
    board.minerals.every((mineral) => isUnearthed(board, mineral))
  );
}

/** The cell the ore detector points at, while it is still closed */
export function detectedCell(board: Board): number | null {
  const cell = board.detected;
  return cell != null && board.hardness[cell] > 0 ? cell : null;
}
