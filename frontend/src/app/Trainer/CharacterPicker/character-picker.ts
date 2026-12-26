import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  viewChild,
} from '@angular/core';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { InventoryStore } from '../../store/inventory.store';
import { PriceStore } from '../../store/price.store';
import { TrainerStore } from '../../store/trainer.store';
import { trainerSpriteName, trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { findSprite, TRAINER_SPRITES } from '../catalog/catalog';
import { AmountPipe } from '../../shared/AmountPipe/amount.pipe';

/** Modal over the trainer card where the character is chosen, over the card */
@Component({
  selector: 'app-character-picker',
  templateUrl: './character-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, AmountPipe, NgOptimizedImage, PgIconComponent],
  styles: '.locked { background: var(--cline); }',
})
export class CharacterPickerComponent {
  protected readonly trainerStore = inject(TrainerStore);
  protected readonly inventory = inject(InventoryStore);
  protected readonly prices = inject(PriceStore);

  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly characters = TRAINER_SPRITES.map((sprite) => ({
    ...sprite,
    name: trainerSpriteName(sprite.id),
    url: trainerSpriteUrl(sprite.id),
  }));

  protected readonly sprite = computed(() => findSprite(this.trainerStore.spriteId()));

  constructor() {
    // To know which of the characters on sale have been bought
    this.inventory.show();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** The dialog covers the whole window, so a click on it is a click outside the list */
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
