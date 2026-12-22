import { PageRect } from '../page-zoom';

/** Between the menu and the row of its friend, under it and over it */
const GAP_UNDER = 2;
const GAP_OVER = 8;

type Edges = Pick<PageRect, 'top' | 'bottom'>;

/**
 * Where the menu of a friend goes, from the top of [panel]: right under their row, or over it when
 * it does not fit under. Never out of the panel.
 */
export function friendMenuTop(row: Edges, height: number, panel: Edges): number {
  const under = row.bottom + GAP_UNDER;
  const top = under + height <= panel.bottom ? under : row.top - GAP_OVER - height;
  return Math.max(top, panel.top) - panel.top;
}
