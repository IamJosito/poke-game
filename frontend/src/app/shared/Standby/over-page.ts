import { DOCUMENT } from '@angular/common';
import { afterNextRender, DestroyRef, ElementRef, inject, Signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';
import { StandbyService } from './standby.service';

/**
 * Puts the `dialog` of a component over the whole page, which waits as it was until the component
 * is gone. The «back» of the browser and a link that goes elsewhere call `leave`, which tells
 * whether it has left or is still there, as when it asks first.
 */
export function overPage(
  dialog: Signal<ElementRef<HTMLDialogElement>>,
  leave: () => boolean,
): void {
  const standby = inject(StandbyService);
  const window = inject(DOCUMENT).defaultView;
  // A link of the menu leaves it, and then the page it was over is asked as always
  let away = false;
  inject(Router)
    .events.pipe(
      filter((event) => event instanceof NavigationStart),
      takeUntilDestroyed(),
    )
    .subscribe(({ navigationTrigger }) => {
      // The one of the entry added below is not a way out of the page
      if (navigationTrigger !== 'popstate') {
        away = true;
        leave();
      }
    });

  let release: () => void = () => undefined;
  let popped = false;
  // The «back» of the browser leaves this, not the page: it goes to this same address
  const push = () => window?.history.pushState(window.history.state, '');
  const back = () => {
    // It was for what was here just before, but it has taken the entry of this one
    if (standby.returning) {
      push();
      return;
    }
    popped = true;
    if (!leave()) {
      popped = false;
      push();
    }
  };
  afterNextRender(() => {
    const element = dialog().nativeElement;
    release = standby.hold(element);
    // Over any dialog the page had open. `showModal` is missing in the test DOM
    element.showModal?.();
    // Not on a button: a key meant for the game under it would press it
    element.focus();
    push();
    window?.addEventListener('popstate', back);
  });
  inject(DestroyRef).onDestroy(() => {
    window?.removeEventListener('popstate', back);
    // The focus goes back to where it was
    dialog().nativeElement.close?.();
    release();
    if (!popped && !away) {
      standby.returning = true;
      window?.addEventListener('popstate', () => setTimeout(() => (standby.returning = false)), {
        once: true,
      });
      window?.history.back();
    }
  });
}
