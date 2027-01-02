import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { heldItem } from '../../catalog/held-items';
import { TranslationKey } from '../../i18n/translations';
import { CANDY_IMAGE, RARE_CANDY } from '../../models/candy.model';
import { LanguageService } from '../../services/language.service';
import { DailyGiftStore } from '../../store/daily-gift.store';
import { AmountPipe } from '../AmountPipe/amount.pipe';
import { BoldTextComponent } from '../BoldText/bold-text';
import { HeldItemIconComponent } from '../HeldItems/held-item-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** The gift of the day: closed until it is pressed, and then what came out of it */
@Component({
  selector: 'app-daily-gift-dialog',
  templateUrl: './daily-gift-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AmountPipe, BoldTextComponent, HeldItemIconComponent, NgOptimizedImage, TranslatePipe],
})
export class DailyGiftDialogComponent {
  protected readonly store = inject(DailyGiftStore);
  private readonly language = inject(LanguageService);

  protected readonly name = computed(() => {
    const id = this.store.gift()?.itemId;
    if (id === RARE_CANDY) {
      return this.language.translate('candy.name');
    }
    return id ? (heldItem(id)?.name[this.language.language()] ?? '') : '';
  });

  protected readonly candy = { id: RARE_CANDY, image: CANDY_IMAGE };

  protected readonly rarity = computed(
    (): TranslationKey => `rarity.${this.store.gift()?.rarity ?? 'common'}`,
  );

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Escape */
  protected cancel(event: Event): void {
    event.preventDefault();
    this.store.close();
  }
}
