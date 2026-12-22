import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ITEM_MAX, ItemKind, stacks } from '../../../models/inventory.model';
import { LanguageService } from '../../../services/language.service';
import { CartStore } from '../../../Shop/cart.store';
import { BALLS_ON_SALE, MAX_QUANTITY } from '../../../Shop/shop-catalog';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { QuantityStepperComponent } from '../../../shared/QuantityStepper/quantity-stepper';
import { SegmentedControlComponent } from '../../../shared/SegmentedControl/segmented-control';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { berryNameKey } from '../../../shared/Wallet/ActiveBerry/active-berry';
import { BERRIES, berrySpriteUrl } from '../../../shared/Wallet/berries';
import { InventoryStore } from '../../../store/inventory.store';
import { PriceStore } from '../../../store/price.store';
import { WalletStore } from '../../../store/wallet.store';
import { ballSpriteUrl } from '../balls/ball-catalog';
import { AmountPipe } from '../../../shared/AmountPipe/amount.pipe';

type Tab = 'pokeballs' | 'berries';

/** Something on the shelf of the quick shop */
type Entry = { kind: ItemKind; id: string; name: string; price: number; image: string };

/** What a purchase came to, said until the cart changes */
type Failure =
  'notEnoughMoney' | 'alreadyOwned' | 'itemLimit' | 'priceChanged' | 'invalid' | 'failed';

/**
 * A small shop over the minigame, for when the Poké Balls run out: the balls and the berries of
 * the shop in two tabs, with a cart of its own that is paid with the same checkout. It has a fixed
 * height and scrolls inside, so the minigame behind is never left and its streak is kept.
 */
@Component({
  selector: 'app-quick-shop',
  templateUrl: './quick-shop.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AmountPipe,
    PgIconComponent,
    NgOptimizedImage,
    QuantityStepperComponent,
    SegmentedControlComponent,
    TranslatePipe,
  ],
  // Its own cart, so what is in the cart of the shop is neither shown nor paid here
  providers: [CartStore],
})
export class QuickShopComponent {
  readonly closed = output<void>();
  /** Fires once the purchase went through */
  readonly bought = output<void>();

  protected readonly cart = inject(CartStore);
  private readonly inventory = inject(InventoryStore);
  private readonly prices = inject(PriceStore);
  private readonly wallet = inject(WalletStore);
  private readonly languageService = inject(LanguageService);
  private readonly language = this.languageService.language;
  protected readonly stacks = stacks;

  protected readonly tab = signal<Tab>('pokeballs');
  protected readonly tabs = computed(() => [
    { id: 'pokeballs', label: this.languageService.translate('shop.pokeballs') },
    { id: 'berries', label: this.languageService.translate('shop.berries') },
  ]);
  protected readonly buying = signal(false);
  protected readonly failure = signal<Failure | null>(null);

  protected readonly shelf = computed((): Entry[] => {
    if (this.tab() === 'pokeballs') {
      return BALLS_ON_SALE.map(({ ball }) => ({
        kind: 'ball' as const,
        id: ball.name,
        name: ball.label[this.language()],
        price: this.prices.priceOf('ball', ball.name) ?? 0,
        image: ballSpriteUrl(ball),
      }));
    }
    return BERRIES.map(({ id }) => ({
      kind: 'berry' as const,
      id,
      name: this.languageService.translate(berryNameKey(id)),
      price: this.prices.priceOf('berry', id) ?? 0,
      image: berrySpriteUrl(id),
    }));
  });

  protected readonly lines = computed(() =>
    this.cart.lines().map((line) => ({
      ...line,
      name: this.nameOf(line.kind, line.id),
      price: this.prices.priceOf(line.kind, line.id) ?? 0,
    })),
  );

  protected readonly balance = computed(() => this.wallet.wallet().pokedollars);
  /** What the money falls short by; zero or less when it is enough */
  protected readonly missing = computed(() => this.cart.total() - this.balance());

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private pressedOutside = false;

  constructor() {
    void this.prices.load();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** The most units of an item the cart takes: what still fits in the bag */
  protected cap(kind: ItemKind, id: string): number {
    const owned =
      (kind === 'ball' ? this.inventory.balls() : this.inventory.berries()).get(id) ?? 0;
    return Math.min(MAX_QUANTITY, Math.max(0, ITEM_MAX - owned));
  }

  protected setQuantity(kind: ItemKind, id: string, units: number): void {
    this.failure.set(null);
    this.cart.set(kind, id, Math.min(units, this.cap(kind, id)));
  }

  protected async pay(): Promise<void> {
    if (this.buying() || !this.cart.lines().length || this.missing() > 0) {
      return;
    }
    this.buying.set(true);
    this.failure.set(null);
    const outcome = await this.inventory.checkout(this.cart.lines(), this.cart.total());
    if (outcome.status === 'priceChanged') {
      // The new prices are on screen before the purchase can be confirmed again
      await this.prices.load();
    }
    this.buying.set(false);
    if (outcome.status === 'bought') {
      this.cart.clear();
      this.bought.emit();
      this.closed.emit();
    } else {
      this.failure.set(outcome.status);
    }
  }

  protected failureKey(failure: Failure) {
    return `shop.${failure}` as const;
  }

  protected press(event: MouseEvent): void {
    this.pressedOutside = this.isOutside(event);
  }

  /** A click on the backdrop closes; a drag that merely ends there does not */
  protected clickOutside(event: MouseEvent): void {
    if (this.pressedOutside && this.isOutside(event)) {
      this.close();
    }
  }

  protected close(event?: Event): void {
    // Escape: the parent removes the dialog
    event?.preventDefault();
    this.closed.emit();
  }

  private nameOf(kind: ItemKind, id: string): string {
    if (kind === 'ball') {
      return BALLS_ON_SALE.find(({ ball }) => ball.name === id)?.ball.label[this.language()] ?? id;
    }
    return this.languageService.translate(berryNameKey(id));
  }

  /** The backdrop reports the dialog as its target, so only the position tells them apart */
  private isOutside({ target, clientX, clientY }: MouseEvent): boolean {
    const dialog = this.dialog().nativeElement;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return (
      target === dialog && (clientX < left || clientX > right || clientY < top || clientY > bottom)
    );
  }
}
