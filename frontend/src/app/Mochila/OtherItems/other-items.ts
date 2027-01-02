import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GlobalItemId } from '../../models/global-item.model';
import { LanguageService } from '../../services/language.service';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { PokeBallComponent } from '../../shared/PokeBall/poke-ball';
import { ToastService } from '../../shared/Toast/toast.service';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { CANDY_IMAGE } from '../../models/candy.model';
import { CandyStore } from '../../store/candy.store';
import { GlobalItemStore } from '../../store/global-item.store';
import { CandyDialogComponent } from '../CandyDialog/candy-dialog';
import { globalItemImage } from './global-item-image';

/**
 * The section «Others» of the bag, a list of cards: first the items that stack and are used, the
 * Rare Candy while there is any, and then the global items the account has, each with its switch;
 * those it does not have are not listed.
 */
@Component({
  selector: 'app-other-items',
  templateUrl: './other-items.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CandyDialogComponent,
    NgOptimizedImage,
    PgIconComponent,
    PokeBallComponent,
    RouterLink,
    TranslatePipe,
  ],
  host: { class: 'flex min-h-0 flex-1 flex-col gap-3' },
})
export class OtherItemsComponent {
  protected readonly globals = inject(GlobalItemStore);
  protected readonly candies = inject(CandyStore);
  protected readonly candyImage = CANDY_IMAGE;
  /** The dialog to use a candy is open, which also stays once the last one is used */
  protected readonly using = signal(false);
  private readonly toasts = inject(ToastService);
  private readonly languageService = inject(LanguageService);

  protected readonly items = computed(() =>
    (this.globals.items() ?? [])
      .filter(({ owned }) => owned)
      .map((item) => ({
        ...item,
        image: globalItemImage(item.id),
        nameKey: `globalItemNames.${item.id}` as const,
        descriptionKey: `globalItemTexts.${item.id}` as const,
      })),
  );

  constructor() {
    this.globals.show();
    this.candies.show();
  }

  protected async flip(id: GlobalItemId, enabled: boolean): Promise<void> {
    if (!(await this.globals.enable(id, !enabled))) {
      this.toasts.error(this.languageService.translate('globalItems.failed'));
    }
  }
}
