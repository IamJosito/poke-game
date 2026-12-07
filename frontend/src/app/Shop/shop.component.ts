import { DecimalPipe, NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ballSpriteUrl, BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { CardStyle } from '../models/trainer.model';
import { ItemKind } from '../models/inventory.model';
import { LanguageService } from '../services/language.service';
import { DRAWER_SLIDE_MS } from '../shared/NavDrawer/nav-drawer';
import { PurchaseEffectDirective } from '../shared/Wallet/purchase-effect.directive';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { InventoryStore } from '../store/inventory.store';
import { WalletStore } from '../store/wallet.store';
import { trainerSpriteName, trainerSpriteUrl } from '../transformer/trainer.transformer';
import { CartStore } from './cart.store';
import { QuantityStepperComponent } from './QuantityStepper/quantity-stepper';
import {
  BALLS_FOR_A_GIFT,
  BALLS_ON_SALE,
  MAX_QUANTITY,
  priceOf,
  SPRITES_ON_SALE,
  STYLES_ON_SALE,
} from './shop-catalog';

export type ShopSection = 'pokeballs' | 'berries' | 'card' | 'characters';

/** Something on a shelf of the shop or in the cart, ready to show */
type Entry = {
  kind: ItemKind;
  id: string;
  name: string;
  price: number;
  image: string | null;
  /** Colours of a card style, drawn as a small card */
  style: CardStyle['colors'] | null;
};

/** What a purchase came to, said until the cart changes */
type Status =
  | { kind: 'bought'; charged: number; gifts: number }
  | { kind: 'notEnoughMoney' | 'alreadyOwned' | 'invalid' | 'failed' };

const BALL_NAMES = new Map(BALLS.map((ball) => [ball.name, ball]));

/**
 * The shop: Poké Balls, berries (none yet), card styles and characters, with a cart that is paid
 * all at once. The server checks every price and the money; a card style or a character is bought
 * only once, and stays on the shelf marked as yours.
 */
@Component({
  selector: 'app-shop',
  templateUrl: './shop.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    ScreenComponent,
    NgOptimizedImage,
    DecimalPipe,
    NgTemplateOutlet,
    QuantityStepperComponent,
    PurchaseEffectDirective,
  ],
})
export class ShopComponent {
  protected readonly cart = inject(CartStore);
  protected readonly inventory = inject(InventoryStore);
  private readonly wallet = inject(WalletStore);
  private readonly language = inject(LanguageService).language;

  protected readonly sections: readonly ShopSection[] = [
    'pokeballs',
    'berries',
    'card',
    'characters',
  ];
  protected readonly section = signal<ShopSection>('pokeballs');
  /** Hides the card styles and characters already bought; off at first */
  protected readonly onlyNotOwned = signal(false);
  protected readonly buying = signal(false);
  protected readonly status = signal<Status | null>(null);
  protected readonly maxQuantity = MAX_QUANTITY;
  /** The cart drawer of the screens without the cart beside the shelves */
  protected readonly cartOpen = signal(false);
  protected readonly cartLeaving = signal(false);
  private readonly cartDialog = viewChild<ElementRef<HTMLDialogElement>>('cartDialog');
  private cartTimer: ReturnType<typeof setTimeout> | undefined;
  protected readonly ballsForAGift = BALLS_FOR_A_GIFT;

  /** What the shelf of the chosen section shows */
  protected readonly shelf = computed((): Entry[] => {
    const entries = this.entriesOf(this.section());
    return this.onlyNotOwned() ? entries.filter((entry) => !this.isOwned(entry)) : entries;
  });

  protected readonly lines = computed(() =>
    this.cart
      .lines()
      .map((line) => ({ ...this.entry(line.kind, line.id), quantity: line.quantity })),
  );

  /** The balls the trainer has, with the price of those that can be bought again */
  protected readonly ownedBalls = computed(() =>
    BALLS.filter(({ name }) => this.inventory.balls().has(name)).map((ball) => ({
      ...this.entry('ball', ball.name),
      quantity: this.inventory.balls().get(ball.name)!,
      onSale: priceOf('ball', ball.name) !== null,
    })),
  );

  protected readonly balance = computed(() => this.wallet.wallet().pokedollars);
  protected readonly left = computed(() => this.balance() - this.cart.total());

  constructor() {
    this.inventory.show();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    effect(() => {
      const dialog = this.cartDialog()?.nativeElement;
      if (dialog && !dialog.open) {
        dialog.showModal?.();
      }
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.cartTimer));
  }

  protected isOwned({ kind, id }: Pick<Entry, 'kind' | 'id'>): boolean {
    return kind !== 'ball' && this.inventory.owns(kind, id);
  }

  protected setQuantity(kind: ItemKind, id: string, units: number): void {
    this.status.set(null);
    this.cart.set(kind, id, units);
  }

  protected add(kind: ItemKind, id: string, units = 1): void {
    this.status.set(null);
    this.cart.add(kind, id, units);
  }

  /** "Buy more" in the inventory: the units typed next to it, 1 if nothing valid was typed */
  protected addMore(id: string, field: HTMLInputElement): void {
    const units = Math.min(MAX_QUANTITY, Math.max(1, Number.parseInt(field.value, 10) || 1));
    field.value = '1';
    this.add('ball', id, units);
  }

  protected async buy(effect: PurchaseEffectDirective): Promise<void> {
    if (this.buying() || !this.cart.lines().length) {
      return;
    }
    this.buying.set(true);
    this.status.set(null);
    const outcome = await this.inventory.checkout(this.cart.lines());
    this.buying.set(false);
    if (outcome.status === 'bought') {
      const gifts = outcome.gifts.reduce((total, { quantity }) => total + quantity, 0);
      this.cart.clear();
      this.status.set({ kind: 'bought', charged: outcome.charged, gifts });
      effect.play(outcome.charged);
    } else {
      this.status.set({ kind: outcome.status });
    }
  }

  protected sectionKey(section: ShopSection) {
    return `shop.${section}` as const;
  }

  protected statusKey(kind: Exclude<Status['kind'], 'bought'>) {
    return `shop.${kind}` as const;
  }

  private entriesOf(section: ShopSection): Entry[] {
    switch (section) {
      case 'pokeballs':
        return BALLS_ON_SALE.map(({ ball }) => this.entry('ball', ball.name));
      case 'card':
        return STYLES_ON_SALE.map(({ id }) => this.entry('card-style', id));
      case 'characters':
        return SPRITES_ON_SALE.map(({ id }) => this.entry('trainer-sprite', id));
      default:
        return [];
    }
  }

  private entry(kind: ItemKind, id: string): Entry {
    const price = priceOf(kind, id) ?? 0;
    if (kind === 'ball') {
      const ball = BALL_NAMES.get(id);
      return {
        kind,
        id,
        name: ball?.label[this.language()] ?? id,
        price,
        image: ball ? ballSpriteUrl(ball) : null,
        style: null,
      };
    }
    if (kind === 'card-style') {
      const style = STYLES_ON_SALE.find((candidate) => candidate.id === id);
      return {
        kind,
        id,
        name: style?.name[this.language()] ?? id,
        price,
        image: null,
        style: style?.colors ?? null,
      };
    }
    return {
      kind,
      id,
      name: trainerSpriteName(id),
      price,
      image: trainerSpriteUrl(id),
      style: null,
    };
  }

  protected openCart(): void {
    clearTimeout(this.cartTimer);
    this.cartLeaving.set(false);
    this.cartOpen.set(true);
  }

  /** Slides out to the right and then leaves the page */
  protected closeCart(): void {
    if (!this.cartOpen() || this.cartLeaving()) {
      return;
    }
    this.cartLeaving.set(true);
    this.cartTimer = setTimeout(() => {
      this.cartOpen.set(false);
      this.cartLeaving.set(false);
    }, DRAWER_SLIDE_MS);
  }

  /** The drawer is the dialog itself, so a click on the dialog is a click on the backdrop */
  protected onCartClick(event: MouseEvent): void {
    if (event.target === this.cartDialog()?.nativeElement) {
      this.closeCart();
    }
  }

  /** Escape slides it out like the close button */
  protected onCartCancel(event: Event): void {
    event.preventDefault();
    this.closeCart();
  }
}
