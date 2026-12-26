import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { SoundService } from '../../sound/sound.service';
import { freezeAnimations } from '../game-speed';
import { PageClock } from './page-clock';

/** On the page while it waits: the styles stop its animations */
export const STANDBY_CLASS = 'pg-standby';
/** On what goes over the page, which does move */
export const OVER_ATTRIBUTE = 'data-over-standby';

/** What the page under a modal could still hear */
const HEARD = ['keydown', 'keyup', 'click', 'pointerdown'] as const;

/**
 * Leaves the page as it is while something else takes the whole screen, like a trade with a friend.
 * Nothing is destroyed: its route stays where it was, and its clock, animations, music and
 * keyboard stop until it is back. What goes over it is a modal `<dialog>`, which covers any other
 * dialog the page had open, and has to provide its own `PageClock`.
 */
@Injectable({ providedIn: 'root' })
export class StandbyService {
  private readonly document = inject(DOCUMENT);
  private readonly clock = inject(PageClock);
  private readonly sound = inject(SoundService);

  /** The entry that something over the page added to the history is on its way out */
  returning = false;

  /** The page waits under `over` until the answer is called, which leaves everything as it was */
  hold(over: HTMLElement): () => void {
    this.clock.pause();
    const thaw = freezeAnimations();
    const playMusic = this.sound.standBy();
    const root = this.document.documentElement;
    over.setAttribute(OVER_ATTRIBUTE, '');
    root.classList.add(STANDBY_CLASS);
    const moving = this.moving(over);
    moving.forEach((animation) => animation.pause());

    const listeners = new AbortController();
    const { signal } = listeners;
    for (const type of HEARD) {
      // With nothing focused, the keys go to the page
      this.document.defaultView?.addEventListener(
        type,
        (event) => {
          if (event.target instanceof Node && !over.contains(event.target)) {
            event.stopImmediatePropagation();
          }
        },
        { capture: true, signal },
      );
      // And those of the dialog reach the document, where the games listen
      over.addEventListener(type, (event) => event.stopPropagation(), { signal });
    }

    let back = false;
    return () => {
      if (back) {
        return;
      }
      back = true;
      listeners.abort();
      root.classList.remove(STANDBY_CLASS);
      moving.forEach((animation) => animation.play());
      thaw();
      playMusic();
      this.clock.resume();
    };
  }

  /** The transitions going on. The animations of the styles stop with the class, also the new ones */
  private moving(over: HTMLElement): Animation[] {
    return (this.document.getAnimations?.() ?? []).filter((animation) => {
      const target = (animation.effect as KeyframeEffect | null)?.target;
      return (
        animation.playState === 'running' &&
        !('animationName' in animation) &&
        !(target && over.contains(target))
      );
    });
  }
}
