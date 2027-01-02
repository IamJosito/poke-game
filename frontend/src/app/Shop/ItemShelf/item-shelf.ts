import { NgOptimizedImage } from '@angular/common';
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
import { CANDY_IMAGE, RARE_CANDY } from '../../models/candy.model';
import { ITEM_MAX } from '../../models/inventory.model';
import { LanguageService } from '../../services/language.service';
import { AmountPipe } from '../../shared/AmountPipe/amount.pipe';
import { HeldItemFiltersComponent } from '../../shared/HeldItems/held-item-filters';
import { HeldItemIconComponent } from '../../shared/HeldItems/held-item-icon';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { QuantityStepperComponent } from '../../shared/QuantityStepper/quantity-stepper';
import { PHONE_SCREEN } from '../../shared/phone-screen';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { HeldItemStore } from '../../store/held-item.store';
import { CandyStore } from '../../store/candy.store';
import { PriceStore } from '../../store/price.store';
import { CartStore } from '../cart.store';
import { MAX_QUANTITY } from '../shop-catalog';
import { itemSummary } from './item-summary';

/** What can be done with an item */
export type ItemState = 'add' | 'inCart' | 'owned';

/**
 * The shelf of the objects. The items to hold are bought only once, and each one is the trainer's
 * also while a Pokémon holds it; the rare ones are not sold, and the berries have a section of
 * their own. The Rare Candy is first, and bought by the unit.
 */
@Component({
  selector: 'app-item-shelf',
  templateUrl: './item-shelf.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AmountPipe,
    HeldItemFiltersComponent,
    HeldItemIconComponent,
    NgOptimizedImage,
    PgIconComponent,
    QuantityStepperComponent,
    TranslatePipe,
  ],
  // From md only the items scroll, under the rule and the filters
  host: { class: 'flex min-w-0 flex-col gap-3 md:min-h-0 md:flex-1' },
})
export class ItemShelfComponent {
  protected readonly heldItems = inject(HeldItemStore);
  private readonly cart = inject(CartStore);
  private readonly prices = inject(PriceStore);
  private readonly language = inject(LanguageService).language;
  protected readonly phone = inject(PHONE_SCREEN)();

  /** The id of an item to put in the cart, or to take out of it */
  readonly pressed = output<string>();
  /** How many Rare Candies the cart has from now on */
  readonly candies = output<number>();

  private readonly candyStore = inject(CandyStore);

  /** The Rare Candy goes with no kind of item, so it is only among all of them */
  protected readonly candy = computed(() => {
    if (this.filter() !== 'all') {
      return null;
    }
    const inCart = this.cart.quantity('item', RARE_CANDY);
    return {
      id: RARE_CANDY,
      image: CANDY_IMAGE,
      price: this.prices.priceOf('item', RARE_CANDY) ?? 0,
      inCart,
      /** The most the cart takes: what still fits in the inventory */
      max: Math.min(MAX_QUANTITY, ITEM_MAX - this.candyStore.quantity()),
    };
  });

  protected readonly filter = signal<HeldItemFilter>('all');
  protected readonly onlyNotOwned = signal(false);
  private readonly catalog = signal<readonly HeldItem[]>([]);

  /** What the trainer has is not known yet, so nothing is offered twice */
  protected readonly loading = computed(
    () => !this.catalog().length || (!this.heldItems.loaded() && !this.heldItems.failed()),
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
    this.candyStore.show();
    void loadHeldItems().then((items) =>
      this.catalog.set(items.filter(({ id, price }) => !isHeldBerry(id) && price !== null)),
    );
  }

  private stateOf(id: string): ItemState {
    if (this.heldItems.owned().has(id)) {
      return 'owned';
    }
    return this.cart.quantity('held-item', id) ? 'inCart' : 'add';
  }
}
