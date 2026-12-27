import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { PgIconComponent, PgIconName } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Modal that warns about something that cannot be undone and asks to go on or to cancel */
@Component({
  selector: 'app-confirm-dialog',
  templateUrl: './confirm-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe],
})
export class ConfirmDialogComponent {
  readonly heading = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input.required<string>();
  /** What going back says, when "Cancel" is not clear */
  readonly cancelLabel = input<string | null>(null);
  /** The warning sign before the heading */
  readonly warning = input(true);
  /** The buttons in the middle instead of on the right */
  readonly centered = input(false);
  /** For what cannot be undone: the button to go on is the danger one */
  readonly danger = input(false);
  /** An icon on the button to go on */
  readonly icon = input<PgIconName | null>(null);
  /** A narrower dialog for a short question; on phones the two buttons share its width */
  readonly compact = input(false);
  /** On phones the two buttons share the width, as in a compact one */
  readonly stretched = input(false);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Escape: the parent removes the dialog */
  protected cancel(event: Event): void {
    event.preventDefault();
    this.cancelled.emit();
  }
}
