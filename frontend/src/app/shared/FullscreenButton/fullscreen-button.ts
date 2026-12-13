import { faCompress } from '@fortawesome/free-solid-svg-icons/faCompress';
import { faExpand } from '@fortawesome/free-solid-svg-icons/faExpand';
import { IconComponent } from '../Icon/icon';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Corners pointing out to go full screen, and in to leave it */
const ICONS = { expand: faExpand, compress: faCompress };

/**
 * Hides the bars of the browser on touch screens. Browsers only allow it after a tap, and
 * Safari on iPhone does not allow it at all: there it explains how to add the game to the
 * home screen, which opens it without bars. Not shown when it was opened that way.
 */
@Component({
  selector: 'app-fullscreen-button',
  templateUrl: './fullscreen-button.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TranslatePipe],
  host: {
    class: 'relative empty:hidden',
    '(document:fullscreenchange)': 'sync()',
    '(document:click)': 'onDocumentClick($event)',
    '(keydown.escape)': 'help.set(false)',
  },
})
export class FullscreenButtonComponent {
  private readonly document = inject(DOCUMENT);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly active = signal(!!this.document.fullscreenElement);
  protected readonly help = signal(false);
  protected readonly visible = this.matches('(pointer: coarse)') && !this.openedFromHomeScreen();
  protected readonly icons = ICONS;

  protected async toggle(): Promise<void> {
    if (!this.document.fullscreenEnabled) {
      this.help.update((shown) => !shown);
      return;
    }
    try {
      if (this.document.fullscreenElement) {
        await this.document.exitFullscreen();
      } else {
        await this.document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch {
      // The browser refused: the home screen still works
      this.help.set(true);
    }
  }

  /** Also changes without the button, as with the back gesture of the phone */
  protected sync(): void {
    this.active.set(!!this.document.fullscreenElement);
  }

  protected onDocumentClick(event: Event): void {
    if (!this.element.nativeElement.contains(event.target as Node)) {
      this.help.set(false);
    }
  }

  private openedFromHomeScreen(): boolean {
    const navigator = this.document.defaultView?.navigator as { standalone?: boolean } | undefined;
    // Going full screen with the button also matches the display mode
    return (
      !this.document.fullscreenElement &&
      (navigator?.standalone === true ||
        this.matches('(display-mode: standalone)') ||
        this.matches('(display-mode: fullscreen)'))
    );
  }

  /** The server has no media queries, so nothing is shown there */
  private matches(query: string): boolean {
    return !!this.document.defaultView?.matchMedia?.(query).matches;
  }
}
