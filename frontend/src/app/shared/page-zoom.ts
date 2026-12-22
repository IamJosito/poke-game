/**
 * On big screens the whole page is zoomed (`--zoom` in `styles.scss`), so it keeps the proportions
 * of the design. The browser gives the places of elements and pointers in pixels of the window, but
 * `left`, `top` and the rest of styles count in pixels of the page. What places something by hand
 * converts them with these functions.
 */
export function pageZoom(): number {
  const root = document.documentElement as HTMLElement & { currentCSSZoom?: number };
  return root.currentCSSZoom || 1;
}

/** A place in the pixels of the page */
export type PageRect = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom' | 'width' | 'height'>;

/** Where an element is on screen, in the pixels of the page */
export function pageRect(element: Element): PageRect {
  const zoom = pageZoom();
  const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
  return {
    left: left / zoom,
    top: top / zoom,
    right: right / zoom,
    bottom: bottom / zoom,
    width: width / zoom,
    height: height / zoom,
  };
}

/** The middle of an element on screen, in the pixels of the page */
export function pageCenter(element: Element): { x: number; y: number } {
  const { left, top, width, height } = pageRect(element);
  return { x: left + width / 2, y: top + height / 2 };
}

/** Where the pointer is, in the pixels of the page */
export function pagePoint({ clientX, clientY }: MouseEvent): { x: number; y: number } {
  const zoom = pageZoom();
  return { x: clientX / zoom, y: clientY / zoom };
}
