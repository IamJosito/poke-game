/** What the menu takes: its width, and its height with every option */
export const MENU_WIDTH = 210;
export const MENU_HEIGHT = 246;
/** Between the menu and its Pokémon, and between the menu and the edges */
const GAP = 8;

type Edges = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

/**
 * Where the menu of a Pokémon goes, in the coordinates of [host]: at its right, at its left when it
 * does not fit there, or over or under it on a narrow screen. Never out of [host] nor of [view],
 * the part of the page in sight.
 */
export function menuPlace(slot: Edges, host: Edges, view: Edges): { left: number; top: number } {
  const beside =
    slot.right + GAP + MENU_WIDTH <= host.right
      ? slot.right + GAP
      : slot.left - GAP - MENU_WIDTH >= host.left
        ? slot.left - GAP - MENU_WIDTH
        : null;
  const under =
    slot.bottom + GAP + MENU_HEIGHT <= view.bottom
      ? slot.bottom + GAP
      : slot.top - GAP - MENU_HEIGHT;
  const left = beside ?? Math.min(slot.left, host.right - MENU_WIDTH);
  const top = beside === null ? under : Math.min(slot.top, view.bottom - GAP - MENU_HEIGHT);
  return {
    left: Math.max(left, host.left) - host.left,
    top: Math.max(top, view.top) - host.top,
  };
}
