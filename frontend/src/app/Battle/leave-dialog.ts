import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';

/** Asks before going anywhere else in the middle of a battle */
@Component({
  selector: 'app-leave-dialog',
  templateUrl: './leave-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent],
})
export class LeaveDialogComponent {
  /** What is lost by leaving */
  readonly text = input<string | null>(null);
  /** The battle can wait as it is, so leaving it and giving it up are not the same */
  readonly waits = input(false);
  readonly left = output<void>();
  readonly paused = output<void>();
  readonly stayed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus, over everything. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Escape keeps battling: the parent removes the dialog */
  protected cancel(event: Event): void {
    event.preventDefault();
    this.stayed.emit();
  }
}
