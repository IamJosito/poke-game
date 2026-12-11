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
import { ActivatedRoute } from '@angular/router';
import { ballSpriteUrl, BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { ITEM_MAX, ItemKind, stacks } from '../models/inventory.model';
import { CardLayout, ThemeId } from '../models/trainer.model';
import { LanguageService } from '../services/language.service';
import {
  ActiveBerryComponent,
  berryEffectText,
  berryNameKey,
} from '../shared/Wallet/ActiveBerry/active-berry';
import { BERRIES, BERRY_DURATION_MS, berryOf, berrySpriteUrl } from '../shared/Wallet/berries';
import { DRAWER_SLIDE_MS } from '../shared/NavDrawer/nav-drawer';
import { PurchaseEffectDirective } from '../shared/Wallet/purchase-effect.directive';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { InventoryStore, UseBerryOutcome } from '../store/inventory.store';
import { TrainerStore } from '../store/trainer.store';
import { WalletStore } from '../store/wallet.store';
import { ThemeService } from '../theme/theme.service';
import { findCardStyle, findTheme, THEMES } from '../Trainer/catalog/catalog';
import { CardThumbnailComponent } from '../Trainer/TrainerCard/designs/card-thumbnail';
import { TrainerCardComponent } from '../Trainer/TrainerCard/trainer-card';
import { TrainerCardDataService } from '../Trainer/TrainerCard/trainer-card-data';
import { trainerSpriteName, trainerSpriteUrl } from '../transformer/trainer.transformer';
import { CartStore } from './cart.store';
import { QuantityStepperComponent } from './QuantityStepper/quantity-stepper';
import {
  BALLS_FOR_A_GIFT,
  BALLS_ON_SALE,
  GIFT_BALL,
  MAX_QUANTITY,
  priceOf,
  SPRITES_ON_SALE,
  STYLES_ON_SALE,
} from './shop-catalog';
import { EmptyStateComponent } from '../shared/EmptyState/empty-state';

export type ShopSection = 'pokeballs' | 'berries' | 'card' | 'themes' | 'characters';

/** What the button of a design or a theme does: in the cart or not, worn or not */
export type CosmeticState = 'add' | 'inCart' | 'use' | 'inUse';

/** Something on a shelf of the shop or in the cart, ready to show */
type Entry = {
  kind: ItemKind;
  id: string;
  name: string;
  price: number;
  image: string | null;
  /** What a berry does */
  detail: string | null;
  /** The design that draws a card style */
  layout: CardLayout | null;
};

/** The trainer card open over the shop: to try designs on, or the one worn */
type OpenCard = { shopMode: boolean; design: string | null };

/** What using a berry came to, said until another one is used */
type BerryStatus = { outcome: UseBerryOutcome; name: string };

/** What a purchase came to, said until the cart changes */
type Status =
  | { kind: 'bought'; charged: number; gifts: number; cosmetics: boolean }
  | { kind: 'notEnoughMoney' | 'alreadyOwned' | 'itemLimit' | 'invalid' | 'failed' };

/** With fewer free units than this, the card of a ball or a berry says how many still fit */
export const FEW_LEFT = 100;

const BALL_NAMES = new Map(BALLS.map((ball) => [ball.name, ball]));

/**
 * The shop: Poké Balls, berries, card designs, themes and characters, with a cart that is paid all
 * at once. Berries are used from the inventory beside it, and the designs and themes bought are
 * worn from their shelf. The server checks every price and the money; a design, a theme or a
 * character is bought only once, and stays on the shelf marked as yours. Designs are tried on
 * the trainer card, and themes on the whole app, without saving them.
 */
@Component({
  selector: 'app-shop',
  templateUrl: './shop.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EmptyStateComponent,
    TranslatePipe,
    ScreenComponent,
    NgOptimizedImage,
    DecimalPipe,
    NgTemplateOutlet,
    QuantityStepperComponent,
    PurchaseEffectDirective,
    ActiveBerryComponent,
    CardThumbnailComponent,
    TrainerCardComponent,
  ],
})
export class ShopComponent {
  protected readonly cart = inject(CartStore);
  protected readonly inventory = inject(InventoryStore);
  private readonly wallet = inject(WalletStore);
  protected readonly trainer = inject(TrainerStore);
  private readonly theme = inject(ThemeService);
  protected readonly cardData = inject(TrainerCardDataService).data;
  private readonly languageService = inject(LanguageService);
  private readonly language = this.languageService.language;
  protected readonly stacks = stacks;
  protected readonly berryMinutes = BERRY_DURATION_MS / 60_000;

  protected readonly sections: readonly ShopSection[] = [
    'pokeballs',
    'berries',
    'card',
    'themes',
    'characters',
  ];
  protected readonly section = signal<ShopSection>('pokeballs');
  /** Hides the designs, themes and characters already had; off at first */
  protected readonly onlyNotOwned = signal(false);
  protected readonly buying = signal(false);
  protected readonly status = signal<Status | null>(null);
  protected readonly berryStatus = signal<BerryStatus | null>(null);
  /** The berry being used, while the server answers */
  protected readonly usingBerry = signal<string | null>(null);
  protected readonly itemMax = ITEM_MAX;
  /** The cart drawer of the screens without the cart beside the shelves */
  protected readonly cartOpen = signal(false);
  protected readonly cartLeaving = signal(false);
  private readonly cartDialog = viewChild<ElementRef<HTMLDialogElement>>('cartDialog');
  private cartTimer: ReturnType<typeof setTimeout> | undefined;
  protected readonly ballsForAGift = BALLS_FOR_A_GIFT;
  /** The trainer card over the shop, if it is open */
  protected readonly card = signal<OpenCard | null>(null);
  /** The theme being tried on the whole app, never saved */
  protected readonly trying = signal<ThemeId | null>(null);

  /** The design worn, when it is not the classic one everybody has */
  protected readonly wornDesign = computed(() => {
    const style = findCardStyle(this.trainer.cardStyleId());
    return style.price > 0 ? { id: style.id, name: style.name[this.language()] } : null;
  });

  /** The designs bought, in the order of the shop, for the panel beside it */
  protected readonly ownedDesigns = computed(() =>
    STYLES_ON_SALE.filter(({ id }) => this.inventory.owns('card-style', id)).map((style) => ({
      id: style.id,
      name: style.name[this.language()],
      inUse: this.state('card-style', style.id) === 'inUse',
    })),
  );
  protected readonly classicInUse = computed(() => this.wornDesign() === null);
  protected readonly tryingName = computed(() => {
    const id = this.trying();
    return id ? findTheme(id).name[this.language()] : null;
  });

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

  /** The berries the trainer has, in the order of the shop */
  protected readonly ownedBerries = computed(() =>
    BERRIES.filter(({ id }) => this.inventory.berries().has(id)).map(({ id }) => ({
      ...this.entry('berry', id),
      quantity: this.inventory.berries().get(id)!,
    })),
  );

  /** The gift balls of the cart that would not fit, and how many of them the trainer has */
  protected readonly giftNoRoom = computed(() => {
    const owned = this.unitsOf('ball', GIFT_BALL);
    if (!this.cart.gifts() || owned + this.cart.gifts() <= ITEM_MAX) {
      return null;
    }
    return { name: BALL_NAMES.get(GIFT_BALL)?.label[this.language()] ?? GIFT_BALL, owned };
  });

  protected readonly balance = computed(() => this.wallet.wallet().pokedollars);
  protected readonly left = computed(() => this.balance() - this.cart.total());

  constructor() {
    // A link can open a section, as the trainer card does with `?section=card`
    const wanted = inject(ActivatedRoute).snapshot.queryParamMap.get('section');
    const section = this.sections.find((candidate) => candidate === wanted);
    if (section) {
      this.section.set(section);
    }
    this.inventory.show();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    effect(() => {
      const dialog = this.cartDialog()?.nativeElement;
      if (dialog && !dialog.open) {
        dialog.showModal?.();
      }
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.cartTimer);
      // A theme tried here is not taken away from the shop
      this.theme.stopTrying();
    });
  }

  protected isOwned({ kind, id }: Pick<Entry, 'kind' | 'id'>): boolean {
    return !stacks(kind) && (priceOf(kind, id) === null || this.inventory.owns(kind, id));
  }

  /** What the button of a design or a theme does now */
  protected state(kind: ItemKind, id: string): CosmeticState {
    if (!this.isOwned({ kind, id })) {
      return this.cart.quantity(kind, id) ? 'inCart' : 'add';
    }
    const worn =
      kind === 'theme' ? this.trainer.themeId() : findCardStyle(this.trainer.cardStyleId()).id;
    return worn === id ? 'inUse' : 'use';
  }

  /** The button of a design or a theme: into the cart, out of it, or worn */
  protected press(kind: ItemKind, id: string): void {
    switch (this.state(kind, id)) {
      case 'add':
        this.add(kind, id);
        break;
      case 'inCart':
        this.setQuantity(kind, id, 0);
        break;
      case 'use':
        this.wear(kind, id);
        break;
    }
  }

  /** What a screen reader hears for the button of a design or a theme */
  protected stateAriaKey(state: CosmeticState) {
    const keys = {
      add: 'shop.addNamed',
      inCart: 'shop.remove',
      use: 'shop.useNamed',
      inUse: 'shop.useNamed',
    } as const;
    return keys[state];
  }

  /** Wears a design or a theme the trainer has; a theme being tried stops being tried */
  protected wear(kind: ItemKind, id: string): void {
    this.trainer.dismissError();
    if (kind === 'theme') {
      this.stopTrying();
      void this.trainer.change({ theme: id as ThemeId });
    } else if (kind === 'card-style') {
      void this.trainer.change({ cardStyle: id });
    }
  }

  /** The design on the trainer card, in the mode of the shop */
  protected tryDesign(id: string): void {
    this.card.set({ shopMode: true, design: id });
  }

  protected openMyCard(): void {
    this.card.set({ shopMode: false, design: null });
  }

  /** The theme on the whole app, until another one is tried or it is stopped */
  protected tryTheme(id: ThemeId): void {
    this.trying.set(id);
    this.theme.tryOn(id);
  }

  protected stopTrying(): void {
    this.trying.set(null);
    this.theme.stopTrying();
  }

  /** Units of a ball or a berry the trainer has */
  protected unitsOf(kind: ItemKind, id: string): number {
    if (kind === 'ball') {
      return this.inventory.balls().get(id) ?? 0;
    }
    return kind === 'berry' ? (this.inventory.berries().get(id) ?? 0) : 0;
  }

  /** Units of a ball or a berry that still fit under the most an account can have */
  protected room(kind: ItemKind, id: string): number {
    return Math.max(0, ITEM_MAX - this.unitsOf(kind, id));
  }

  /** The most units of an item the cart takes */
  protected cap(kind: ItemKind, id: string): number {
    return stacks(kind) ? Math.min(MAX_QUANTITY, this.room(kind, id)) : 1;
  }

  /** Says how many still fit when they are few, or when the cart reached them */
  protected showsRoom(kind: ItemKind, id: string): boolean {
    const room = this.room(kind, id);
    return (
      stacks(kind) &&
      room > 0 &&
      room < MAX_QUANTITY &&
      (room < FEW_LEFT || this.cart.quantity(kind, id) >= room)
    );
  }

  protected setQuantity(kind: ItemKind, id: string, units: number): void {
    this.status.set(null);
    this.cart.set(kind, id, Math.min(units, this.cap(kind, id)));
  }

  protected add(kind: ItemKind, id: string, units = 1): void {
    this.setQuantity(kind, id, this.cart.quantity(kind, id) + units);
  }

  /** Lines over what still fits come down to it, and those with no room leave the cart */
  private fit(): void {
    for (const { kind, id, quantity } of this.cart.lines()) {
      if (quantity > this.cap(kind, id)) {
        this.cart.set(kind, id, this.cap(kind, id));
      }
    }
  }

  /** "Buy more" in the inventory: the units typed next to it, 1 if nothing valid was typed */
  protected addMore(kind: 'ball' | 'berry', id: string, field: HTMLInputElement): void {
    const units = Math.min(MAX_QUANTITY, Math.max(1, Number.parseInt(field.value, 10) || 1));
    field.value = '1';
    this.add(kind, id, units);
  }

  /** Spends one berry, which starts working in place of the one before */
  protected async useBerry(id: string, name: string): Promise<void> {
    if (this.usingBerry()) {
      return;
    }
    this.usingBerry.set(id);
    this.berryStatus.set(null);
    const outcome = await this.inventory.useBerry(id);
    this.usingBerry.set(null);
    this.berryStatus.set({ outcome, name });
  }

  protected berryStatusKey(outcome: Exclude<UseBerryOutcome, 'used'>) {
    return outcome === 'none' ? 'berry.noneLeft' : 'berry.failed';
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
      const cosmetics = this.cart
        .lines()
        .some(({ kind }) => kind === 'card-style' || kind === 'theme');
      this.cart.clear();
      this.status.set({ kind: 'bought', charged: outcome.charged, gifts, cosmetics });
      effect.play(outcome.charged);
    } else {
      if (outcome.status === 'itemLimit') {
        this.fit();
      }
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
      case 'berries':
        return BERRIES.map(({ id }) => this.entry('berry', id));
      case 'card':
        return STYLES_ON_SALE.map(({ id }) => this.entry('card-style', id));
      case 'themes':
        return THEMES.map(({ id }) => this.entry('theme', id));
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
        detail: null,
        layout: null,
      };
    }
    if (kind === 'berry') {
      const berry = berryOf(id);
      return {
        kind,
        id,
        name: this.languageService.translate(berryNameKey(id)),
        price,
        image: berrySpriteUrl(id),
        detail: berry ? berryEffectText(berry, this.languageService) : null,
        layout: null,
      };
    }
    if (kind === 'card-style') {
      const style = findCardStyle(id);
      return {
        kind,
        id,
        name: style.name[this.language()],
        price,
        image: null,
        detail: null,
        layout: style.layout,
      };
    }
    if (kind === 'theme') {
      return {
        kind,
        id,
        name: findTheme(id).name[this.language()],
        price,
        image: null,
        detail: null,
        layout: null,
      };
    }
    return {
      kind,
      id,
      name: trainerSpriteName(id),
      price,
      image: trainerSpriteUrl(id),
      detail: null,
      layout: null,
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
