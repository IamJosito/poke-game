import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationKey } from '../../../i18n/translations';
import { ExpeditionResult } from '../../../models/mine.model';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../../sound/sound.service';
import { mineralArt } from '../mineral-art';

const MESSAGES = {
  left: 'mine.overLeft',
  collapsed: 'mine.overCollapsed',
  cleared: 'mine.overCleared',
} as const;

/** What an expedition that ended takes to the bag */
@Component({
  selector: 'app-mine-result-dialog',
  templateUrl: './result-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe, RouterLink],
})
export class MineResultDialogComponent {
  readonly result = input.required<ExpeditionResult>();
  readonly closed = output<void>();

  protected readonly message = computed(() => MESSAGES[this.result().reason]);
  protected readonly rows = computed(() =>
    this.result().collected.map(({ itemId, quantity }) => ({
      itemId,
      quantity,
      image: mineralArt(itemId),
      name: `materials.${itemId}` as TranslationKey,
    })),
  );

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    inject(SoundService).play('digOver');
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Escape: the parent removes the dialog */
  protected cancel(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }
}
