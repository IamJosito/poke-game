import { DecimalPipe, NgOptimizedImage } from '@angular/common';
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
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { InventoryStore } from '../../store/inventory.store';
import { TrainerStore } from '../../store/trainer.store';
import { trainerSpriteName, trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { findCardStyle, findSprite, TRAINER_SPRITES } from '../catalog/catalog';

/** Modal over the trainer card where the character is chosen, in the colours of the card */
@Component({
  selector: 'app-character-picker',
  templateUrl: './character-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DecimalPipe, NgOptimizedImage],
})
export class CharacterPickerComponent {
  protected readonly trainerStore = inject(TrainerStore);
  protected readonly inventory = inject(InventoryStore);

  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly characters = TRAINER_SPRITES.map((sprite) => ({
    ...sprite,
    name: trainerSpriteName(sprite.id),
    url: trainerSpriteUrl(sprite.id),
  }));

  protected readonly sprite = computed(() => findSprite(this.trainerStore.spriteId()));
  protected readonly cardStyle = computed(() => findCardStyle(this.trainerStore.cardStyleId()));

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
