import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  output,
  viewChild,
} from '@angular/core';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';

/** Asks before leaving the mine with the expedition open: keeping on comes first */
@Component({
  selector: 'app-leave-mine-dialog',
  templateUrl: './leave-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent],
})
export class LeaveMineDialogComponent {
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
