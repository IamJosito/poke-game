import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import {
  filterOf,
  HeldItem,
  HeldItemFilter,
  isHeldBerry,
  loadHeldItems,
} from '../../catalog/held-items';
import { LanguageService } from '../../services/language.service';
import { AmountPipe } from '../../shared/AmountPipe/amount.pipe';
import { HeldItemFiltersComponent } from '../../shared/HeldItems/held-item-filters';
import { HeldItemIconComponent } from '../../shared/HeldItems/held-item-icon';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../../shared/phone-screen';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../../store/auth.store';
import { HeldItemStore } from '../../store/held-item.store';
import { PriceStore } from '../../store/price.store';
import { CartStore } from '../cart.store';
import { itemSummary } from './item-summary';

/** What can be done with an item: a visitor only looks at them */
export type ItemState = 'account' | 'add' | 'inCart' | 'owned';

/**
 * The shelf of the items to hold: each one is bought only once, and it is the trainer's also while
 * a Pokémon holds it. The rare ones are not sold, and the berries have a section of their own.
 */
@Component({
  selector: 'app-item-shelf',
  templateUrl: './item-shelf.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AmountPipe,
    HeldItemFiltersComponent,
    HeldItemIconComponent,
    PgIconComponent,
    TranslatePipe,
  ],
  // From md only the items scroll, under the rule and the filters
  host: { class: 'flex min-w-0 flex-col gap-3 md:min-h-0 md:flex-1' },
})
export class ItemShelfComponent {
  protected readonly auth = inject(AuthStore);
  protected readonly heldItems = inject(HeldItemStore);
  private readonly cart = inject(CartStore);
  private readonly prices = inject(PriceStore);
  private readonly language = inject(LanguageService).language;
  protected readonly phone = inject(PHONE_SCREEN)();

  /** The id of an item to put in the cart, or to take out of it */
  readonly pressed = output<string>();

  protected readonly filter = signal<HeldItemFilter>('all');
  protected readonly onlyNotOwned = signal(false);
  private readonly catalog = signal<readonly HeldItem[]>([]);

  /** What the trainer has is not known yet, so nothing is offered twice */
  protected readonly loading = computed(
    () =>
      !this.catalog().length ||
      (this.auth.isLoggedIn() && !this.heldItems.loaded() && !this.heldItems.failed()),
  );

  /** What can still be bought first */
  protected readonly items = computed(() => {
    const filter = this.filter();
    const items = this.catalog()
      .filter((item) => filter === 'all' || filterOf(item) === filter)
      .map(({ id, name }) => ({
        id,
        name: name[this.language()],
        summary: itemSummary(id, this.language(), this.phone),
        price: this.prices.priceOf('held-item', id) ?? 0,
        state: this.stateOf(id),
      }));
    const left = items.filter(({ state }) => state !== 'owned');
    return this.onlyNotOwned()
      ? left
      : [...left, ...items.filter(({ state }) => state === 'owned')];
  });

  constructor() {
    void loadHeldItems().then((items) =>
      this.catalog.set(items.filter(({ id, price }) => !isHeldBerry(id) && price !== null)),
    );
  }

  private stateOf(id: string): ItemState {
    if (!this.auth.isLoggedIn()) {
      return 'account';
    }
    if (this.heldItems.owned().has(id)) {
      return 'owned';
    }
    return this.cart.quantity('held-item', id) ? 'inCart' : 'add';
  }
}
