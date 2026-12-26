import { pageRect, pageZoom } from '../page-zoom';

/** Where the element being explained is, in the viewport */
export type TooltipAnchor = { left: number; top: number; width: number; bottom: number };

/** Gap between a tooltip, its anchor and the sides of the screen */
const MARGIN = 8;

/**
 * Where a fixed tooltip goes: above its anchor if there is `height` of room, else below, centred
 * on it and never past the sides of the screen. `arrow` is the middle of the anchor, from the
 * left of the tooltip. With `below` it never goes above.
 */
export function tooltipPosition(
  { left, top, width, bottom }: TooltipAnchor,
  tooltipWidth: number,
  height: number,
  below = false,
) {
  const middle = left + width / 2;
  const furthest = window.innerWidth / pageZoom() - tooltipWidth - MARGIN;
  const start = Math.max(MARGIN, Math.min(furthest, middle - tooltipWidth / 2));
  const above = !below && top > height;
  return {
    above,
    left: start,
    top: above ? top - MARGIN : bottom + MARGIN,
    arrow: middle - start,
    /** The tooltip grows out of the tip of its arrow */
    origin: `${middle - start}px ${above ? '100%' : '0'}`,
  };
}

export function anchorOf(element: Element): TooltipAnchor {
  const { left, top, width, bottom } = pageRect(element);
  return { left, top, width, bottom };
}
