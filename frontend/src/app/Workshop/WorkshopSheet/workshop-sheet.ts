import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../sound/sound.service';

/**
 * A panel of the Workshop that comes up from the bottom of a phone, as a trainer card, leaving
 * the crafting table in sight above it
 */
@Component({
  selector: 'app-workshop-sheet',
  templateUrl: './workshop-sheet.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent],
})
export class WorkshopSheetComponent {
  readonly heading = input.required<string>();
  /** Covers more of the screen, for what has much to choose from */
  readonly tall = input(false, { transform: booleanAttribute });
  readonly closed = output<void>();

  private readonly sound = inject(SoundService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    this.sound.play('open');
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Escape: the parent removes the sheet */
  protected close(event?: Event): void {
    event?.preventDefault();
    this.sound.play('close');
    this.closed.emit();
  }

  /** A press outside the sheet lands on the dialog itself */
  protected onClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.close();
    }
  }
}
