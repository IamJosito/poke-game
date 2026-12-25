import { PageRect } from '../page-zoom';

/** Between a menu and what opened it, and the least between it and the ends of the panel */
const GAP = 4;
const MARGIN = 8;

type Edges = Pick<PageRect, 'top' | 'bottom'>;

/**
 * Where a menu goes, from the top of [panel]: right under the row or button that opened it, or over
 * it when it does not fit under. Never out of the panel.
 */
export function friendMenuTop(row: Edges, height: number, panel: Edges): number {
  const under = row.bottom + GAP;
  const top = under + height <= panel.bottom - MARGIN ? under : row.top - GAP - height;
  return Math.max(top - panel.top, MARGIN);
}
