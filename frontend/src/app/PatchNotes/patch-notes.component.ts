import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  output,
  viewChild,
} from '@angular/core';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { APP_VERSION } from '../version';
import { PatchNotesService } from './patch-notes.service';
import { RELEASES } from './releases';

/** Modal with what is new in each version of the app, open to guests too */
@Component({
  selector: 'app-patch-notes',
  templateUrl: './patch-notes.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent],
})
export class PatchNotesComponent {
  protected readonly announced = inject(PatchNotesService).announced;
  protected readonly releases = RELEASES;
  protected readonly version = APP_VERSION;
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** The dialog covers the whole window, so a click on it is a click outside the card */
  protected onClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.close();
    }
  }

  protected close(event?: Event): void {
    // Escape: the parent removes the dialog
    event?.preventDefault();
    this.closed.emit();
  }
}
