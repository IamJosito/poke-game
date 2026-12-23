import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';

/**
 * The modal dialog on top. Its backdrop takes the whole window and nothing out of it can be hit, so
 * it is what there is in a corner far from the notices. The test DOM cannot tell.
 */
function topDialog(document: Document): Element | null {
  const { innerHeight } = document.defaultView!;
  return (
    document.elementFromPoint?.(1, innerHeight - 1)?.closest('dialog[open]') ??
    [...document.querySelectorAll('dialog[open]')].at(-1) ??
    null
  );
}

/**
 * Notices seen and pressed over anything. A popover is over every dialog, but what is out of a
 * modal one cannot be pressed: so while there are dialogs open, it lives inside the one on top.
 */
@Directive({
  selector: '[appOverDialogs]',
  // What is pressed here is nothing to the dialog that lends its place
  host: { popover: 'manual', '(click)': '$event.stopPropagation()' },
})
export class OverDialogsDirective {
  private readonly element: HTMLElement = inject(ElementRef).nativeElement;
  private readonly document = this.element.ownerDocument;
  private home: Element | null = null;
  private observer: MutationObserver | null = null;

  constructor() {
    afterNextRender(() => {
      this.home = this.element.parentElement;
      this.show();
      this.settle();
      this.observer = new MutationObserver(() => this.settle());
      this.observer.observe(this.document.body, {
        subtree: true,
        childList: true,
        attributeFilter: ['open'],
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.observer?.disconnect();
      // It may be out of the place where Angular looks for it
      this.element.remove();
    });
  }

  /** To the dialog on top or, without any, back to where it was */
  private settle(): void {
    const place = topDialog(this.document) ?? this.home;
    if (place && this.element.parentElement !== place) {
      place.appendChild(this.element);
      this.show();
    }
  }

  private show(): void {
    // Missing in the test DOM
    this.element.hidePopover?.();
    this.element.showPopover?.();
  }
}
