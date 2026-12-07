import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  output,
  viewChild,
} from '@angular/core';
import { SidebarComponent } from '../Sidebar/sidebar';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** The menu of the trainer as a drawer over the page, for the screens too narrow for a sidebar */
@Component({
  selector: 'app-nav-drawer',
  templateUrl: './nav-drawer.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, SidebarComponent],
})
export class NavDrawerComponent {
  readonly closed = output<void>();
  readonly cardRequested = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** The drawer is the dialog itself, so a click on the dialog is a click on the backdrop */
  protected onClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.closed.emit();
    }
  }

  /** Escape: the parent removes the drawer */
  protected cancel(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }
}
