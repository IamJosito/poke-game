import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FooterInfoComponent } from '../FooterInfo/footer-info';
import { FullscreenButtonComponent } from '../FullscreenButton/fullscreen-button';
import { SidebarComponent } from '../Sidebar/sidebar';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { UpcomingMenuComponent } from '../UpcomingMenu/upcoming-menu';

/** How long the drawer takes to slide out, the same as in `styles.scss` */
export const DRAWER_SLIDE_MS = 200;

/** The menu of the trainer as a drawer over the page, for the screens too narrow for a sidebar */
@Component({
  selector: 'app-nav-drawer',
  templateUrl: './nav-drawer.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    SidebarComponent,
    UpcomingMenuComponent,
    FooterInfoComponent,
    FullscreenButtonComponent,
  ],
})
export class NavDrawerComponent {
  /** The drawer has slid out, so the parent can remove it */
  readonly closed = output<void>();
  readonly cardRequested = output<void>();
  readonly boxRequested = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly leaving = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  /** Slides out and then tells the parent, which does what the trainer asked for */
  protected leave(then: () => void): void {
    if (this.leaving()) {
      return;
    }
    this.leaving.set(true);
    this.timer = setTimeout(then, DRAWER_SLIDE_MS);
  }

  protected close(): void {
    this.leave(() => this.closed.emit());
  }

  /** The drawer is the dialog itself, so a click on the dialog is a click on the backdrop */
  protected onClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.close();
    }
  }

  /** Escape: the parent removes the drawer */
  protected cancel(event: Event): void {
    event.preventDefault();
    this.close();
  }
}
