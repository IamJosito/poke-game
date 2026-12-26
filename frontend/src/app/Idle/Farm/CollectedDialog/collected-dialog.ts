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
import { CollectedItem } from '../../../models/farm.model';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { SoundService } from '../../../sound/sound.service';
import { BonguriSpriteComponent } from '../BonguriTree/bonguri-sprite';

/** What collecting every tree gave */
@Component({
  selector: 'app-collected-dialog',
  templateUrl: './collected-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe, RouterLink, BonguriSpriteComponent],
})
export class CollectedDialogComponent {
  readonly collected = input.required<readonly CollectedItem[]>();
  readonly closed = output<void>();

  protected readonly rows = computed(() =>
    this.collected().map(({ itemId, quantity }) => ({
      itemId,
      quantity,
      name: `materials.${itemId}` as TranslationKey,
    })),
  );
  protected readonly total = computed(() =>
    this.collected().reduce((total, { quantity }) => total + quantity, 0),
  );

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    inject(SoundService).play('reward');
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Escape: the parent removes the dialog */
  protected cancel(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }
}
