import { DestroyRef, Directive, ElementRef, inject, signal } from '@angular/core';

/** How far from what is on screen the sprites of a list are asked for, in heights of the list */
export const SPRITES_AHEAD = '150% 0px';

/**
 * A long list that scrolls by itself. The browsers bring the images they are told to load late from
 * thousands of pixels away, which is most of a list: here each place asks for its own a bit before
 * it is scrolled to.
 */
@Directive({ selector: '[appSpriteList]' })
export class SpriteListDirective {
  private readonly places = new Map<Element, () => void>();
  /** Missing on the server and in the test DOM, where every sprite is there from the start */
  private readonly observer =
    typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver((entries) => this.bring(entries), {
          root: inject<ElementRef<HTMLElement>>(ElementRef).nativeElement,
          rootMargin: SPRITES_AHEAD,
        });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.observer?.disconnect());
  }

  /** Calls `near` once, as that place gets near; the answer stops waiting for it */
  watch(place: Element, near: () => void): () => void {
    if (!this.observer) {
      near();
      return () => undefined;
    }
    this.places.set(place, near);
    this.observer.observe(place);
    return () => this.leave(place);
  }

  private bring(entries: IntersectionObserverEntry[]): void {
    for (const { isIntersecting, target } of entries) {
      if (isIntersecting) {
        this.places.get(target)?.();
        this.leave(target);
      }
    }
  }

  private leave(place: Element): void {
    this.places.delete(place);
    this.observer?.unobserve(place);
  }
}

/** A place of the list, which shows its sprite while it is `near()`: once it has been, for good */
@Directive({ selector: '[appSpritePlace]', exportAs: 'spritePlace' })
export class SpritePlaceDirective {
  private readonly shown = signal(false);
  readonly near = this.shown.asReadonly();

  constructor() {
    const place = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // With no list around, there is nothing to scroll and it is seen from the start
    const list = inject(SpriteListDirective, { optional: true });
    const near = () => this.shown.set(true);
    if (list) {
      inject(DestroyRef).onDestroy(list.watch(place, near));
    } else {
      near();
    }
  }
}
