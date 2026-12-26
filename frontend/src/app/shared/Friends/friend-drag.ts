import { signal } from '@angular/core';
import { pagePoint, pageRect } from '../page-zoom';

/** How long a finger stays still on a friend to pick them up: less is a scroll or a tap */
export const HOLD_MS = 350;
/** How far the pointer goes, in pixels, before it is a drag and not a click */
const SLACK = 6;
/** How close to the top or the bottom of the list it scrolls on its own, and how fast at most */
const EDGE = 44;
const MAX_STEP = 12;
/** How long the click that some browsers send after letting go can take */
const CLICK_MS = 100;

/** Who is being dragged, the group under the pointer and where the pointer is in the panel */
export type Dragging = { friendId: number; over: string | null; x: number; y: number };

type DragParts = {
  panel: () => HTMLElement;
  list: () => HTMLElement;
  /** Let go over a group, by its key */
  dropped: (friendId: number, group: string) => void;
};

/**
 * Drags a friend to a group (`data-group`): with a mouse, as soon as it moves; with a finger, after
 * holding the row, so the list can still be scrolled. Letting go elsewhere does nothing.
 */
export class FriendDrag {
  private readonly dragging = signal<Dragging | null>(null);
  readonly at = this.dragging.asReadonly();

  private release: (() => void) | null = null;
  private touching = false;

  constructor(private readonly parts: DragParts) {}

  /** On `pointerdown` over the row of a friend */
  press(event: PointerEvent, friendId: number): void {
    if (event.button || this.release) {
      return;
    }
    const { pointerId, clientX, clientY } = event;
    const touch = event.pointerType === 'touch';
    let last: MouseEvent = event;
    let frame = 0;

    const start = () => {
      this.locate(friendId, last);
      frame = requestAnimationFrame(scroll);
    };
    const scroll = () => {
      if (this.scrollNear(last)) {
        this.locate(friendId, last);
      }
      frame = requestAnimationFrame(scroll);
    };
    const hold = touch ? setTimeout(start, HOLD_MS) : undefined;

    const move = (moved: PointerEvent) => {
      if (moved.pointerId !== pointerId) {
        return;
      }
      last = moved;
      if (this.dragging()) {
        this.locate(friendId, moved);
      } else if (Math.hypot(moved.clientX - clientX, moved.clientY - clientY) > SLACK) {
        if (touch) {
          this.stop();
        } else {
          start();
        }
      }
    };
    const up = (lifted: PointerEvent) => {
      if (lifted.pointerId !== pointerId) {
        return;
      }
      const dragged = this.dragging();
      this.stop();
      if (dragged) {
        swallowClick();
        if (dragged.over) {
          this.parts.dropped(friendId, dragged.over);
        }
      }
    };
    const cancel = (lost: PointerEvent) => {
      if (lost.pointerId === pointerId) {
        this.stop();
      }
    };

    this.touching = touch;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    this.release = () => {
      clearTimeout(hold);
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }

  /** Leaves the friend where they were */
  stop(): void {
    this.release?.();
    this.release = null;
    this.touching = false;
    this.dragging.set(null);
  }

  /** On `touchmove` over the list, which does not scroll with the finger that drags */
  onTouchMove(event: Event): void {
    if (this.dragging() && event.cancelable) {
      event.preventDefault();
    }
  }

  /** The menu of the browser for holding a finger would end the drag */
  onContextMenu(event: Event): void {
    if (this.touching) {
      event.preventDefault();
    }
  }

  private locate(friendId: number, event: MouseEvent): void {
    const { x, y } = pagePoint(event);
    const { left, top } = pageRect(this.parts.panel());
    const group = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest('[data-group]')
      ?.getAttribute('data-group');
    this.dragging.set({ friendId, over: group ?? null, x: x - left, y: y - top });
  }

  /** Whether the list moved because the pointer is close to one of its ends */
  private scrollNear(event: MouseEvent): boolean {
    const list = this.parts.list();
    const { y } = pagePoint(event);
    const { top, bottom } = pageRect(list);
    const past = Math.min(0, y - top - EDGE) || Math.max(0, y - bottom + EDGE);
    const before = list.scrollTop;
    if (past) {
      list.scrollTop += Math.max(-MAX_STEP, Math.min(MAX_STEP, past / 4));
    }
    return list.scrollTop !== before;
  }
}

/** The click that ends a drag opens nothing and does not close the panel either */
function swallowClick(): void {
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), CLICK_MS);
}
