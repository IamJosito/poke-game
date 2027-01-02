import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { DesignSwatchComponent } from '../Trainer/DesignSwatch/design-swatch';
import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HeldItem, isHeldBerry, loadHeldItems } from '../catalog/held-items';
import { ballSpriteUrl, BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { CANDY_IMAGE, RARE_CANDY } from '../models/candy.model';
import { ITEM_MAX, ItemKind, stacks } from '../models/inventory.model';
import { CardLayout, SoundStyleId, ThemeId } from '../models/trainer.model';
import { LanguageService } from '../services/language.service';
import { berryEffectText, berryNameKey } from '../shared/Wallet/ActiveBerry/active-berry';
import { BERRIES, BERRY_DURATION_MS, berryOf, berrySpriteUrl } from '../shared/Wallet/berries';
import { PurchaseEffectDirective } from '../shared/Wallet/purchase-effect.directive';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../shared/HeldItems/held-item-names';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { CALM_MOTION } from '../shared/reduced-motion';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { CandyStore } from '../store/candy.store';
import { HeldItemStore } from '../store/held-item.store';
import { InventoryStore } from '../store/inventory.store';
import { PriceStore } from '../store/price.store';
import { TrainerStore } from '../store/trainer.store';
import { WalletStore } from '../store/wallet.store';
import { ThemeService } from '../theme/theme.service';
import {
  findCardStyle,
  findSoundStyle,
  findTheme,
  SOUND_STYLES,
  soundStyleTape,
  THEMES,
} from '../Trainer/catalog/catalog';
import { SoundService } from '../sound/sound.service';
import { MusicShelfComponent, SoundPack } from './MusicShelf/music-shelf';
import { TrainerCardComponent } from '../Trainer/TrainerCard/trainer-card';
import { TrainerCardDataService } from '../Trainer/TrainerCard/trainer-card-data';
import { trainerSpriteName, trainerSpriteUrl } from '../transformer/trainer.transformer';
import { CartStore } from './cart.store';
import { ItemShelfComponent } from './ItemShelf/item-shelf';
import { ShinyDoorComponent } from './ShinyDoor/shiny-door';
import { itemSummary } from './ItemShelf/item-summary';
import { PickaxeShelfComponent } from './PickaxeShelf/pickaxe-shelf';
import { EffectShelfComponent } from './EffectShelf/effect-shelf';
import { effectOf } from './effect-catalog';
import { EffectStore } from '../store/effect.store';
import { QuantityStepperComponent } from '../shared/QuantityStepper/quantity-stepper';
import {
  BALLS_FOR_A_GIFT,
  BALLS_ON_SALE,
  GIFT_BALL,
  isAccountOnly,
  MAX_QUANTITY,
  SPRITES_ON_SALE,
  STYLES_ON_SALE,
} from './shop-catalog';
import { AmountPipe } from '../shared/AmountPipe/amount.pipe';

export type ShopSection =
  | 'pokeballs'
  | 'berries'
  | 'objects'
  | 'pickaxes'
  | 'card'
  | 'themes'
  | 'characters'
  | 'effects'
  | 'music';

/** The sections in the pages phones show them in */
const SECTION_PAGES: readonly (readonly ShopSection[])[] = [
  ['pokeballs', 'berries', 'objects'],
  ['pickaxes', 'card', 'themes'],
  ['characters', 'effects', 'music'],
];

/** What the button of a design, a theme or a sound pack does: in the cart or not, worn or not */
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

/** Things of a section shown together, under a heading when it has several groups */
type Group = { heading: 'shop.captureBerries' | 'shop.battleBerries' | null; entries: Entry[] };

/** What a purchase came to, said until the cart changes */
type Status =
  | { kind: 'bought'; charged: number; gifts: number; cosmetics: boolean }
  | {
      kind: 'notEnoughMoney' | 'alreadyOwned' | 'itemLimit' | 'priceChanged' | 'invalid' | 'failed';
    };

/** Time between a paid line leaving the cart and the next one, and until the first coins arrive */
export const PAID_STEP_MS = 90;
export const PAID_MS = 1300;

/** With fewer free units than this, the card of a ball or a berry says how many still fit */
export const FEW_LEFT = 100;

const BALL_NAMES = new Map(BALLS.map((ball) => [ball.name, ball]));

/**
 * The shop: Poké Balls, berries, items to hold, card designs, themes, characters and music, with a cart that is
 * paid all at once. What is owned is kept in the bag; the designs and themes bought can also be worn from
 * their shelf. The server checks every price and the money; a design, a theme or a
 * character is bought only once, and stays on the shelf marked as yours. Designs are tried on
 * the trainer card, and themes on the whole app, without saving them.
 */
@Component({
  selector: 'app-shop',
  templateUrl: './shop.component.html',
  styleUrl: './shop.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PgIconComponent,
    DesignSwatchComponent,
    TranslatePipe,
    ScreenComponent,
    NgOptimizedImage,
    AmountPipe,
    NgTemplateOutlet,
    QuantityStepperComponent,
    PurchaseEffectDirective,
    TrainerCardComponent,
    PickaxeShelfComponent,
    EffectShelfComponent,
    MusicShelfComponent,
    ItemShelfComponent,
    HeldItemIconComponent,
    ShinyDoorComponent,
  ],
})
export class ShopComponent {
  protected readonly cart = inject(CartStore);
  protected readonly inventory = inject(InventoryStore);
  private readonly wallet = inject(WalletStore);
  private readonly prices = inject(PriceStore);
  private readonly effects = inject(EffectStore);
  private readonly heldItems = inject(HeldItemStore);
  private readonly candies = inject(CandyStore);
  private readonly names = inject(HeldItemNames);
  protected readonly auth = inject(AuthStore);
  protected readonly trainer = inject(TrainerStore);
  private readonly theme = inject(ThemeService);
  private readonly sound = inject(SoundService);
  private readonly calmMotion = inject(CALM_MOTION);
  protected readonly cardData = inject(TrainerCardDataService).data;
  private readonly languageService = inject(LanguageService);
  private readonly language = this.languageService.language;
  protected readonly stacks = stacks;
  protected readonly berryMinutes = BERRY_DURATION_MS / 60_000;
  protected readonly phone = inject(PHONE_SCREEN)();
  /** The page of sections on phones */
  protected readonly sectionPage = signal(0);
  protected readonly sections = computed(() =>
    this.phone ? SECTION_PAGES[this.sectionPage()] : SECTION_PAGES.flat(),
  );
  protected readonly section = signal<ShopSection>('pokeballs');
  /** Hides the designs, themes and characters already had; off at first */
  protected readonly onlyNotOwned = signal(false);
  protected readonly buying = signal(false);
  protected readonly status = signal<Status | null>(null);
  /** The cart of the screens without it beside the shelves */
  protected readonly cartOpen = signal(false);
  private readonly cartDialog = viewChild<ElementRef<HTMLDialogElement>>('cartDialog');
  protected readonly ballsForAGift = BALLS_FOR_A_GIFT;
  /** The trainer card over the shop, if it is open */
  protected readonly card = signal<string | null>(null);
  /** The theme being tried on the whole app, never saved */
  protected readonly trying = signal<ThemeId | null>(null);

  protected readonly tryingName = computed(() => {
    const id = this.trying();
    return id ? findTheme(id).name[this.language()] : null;
  });

  /** What the shelf of the chosen section shows */
  protected readonly shelf = computed((): Entry[] => {
    const entries = this.entriesOf(this.section());
    return this.onlyNotOwned() ? entries.filter((entry) => !this.isOwned(entry)) : entries;
  });

  /** The berries that only work in battle go apart; the other sections are one group */
  protected readonly groups = computed((): Group[] => {
    if (this.section() !== 'berries') {
      return [{ heading: null, entries: this.shelf() }];
    }
    const battle = this.battleBerries().map(({ id }) => this.entry('berry', id));
    return [
      { heading: 'shop.captureBerries', entries: this.shelf() },
      ...(battle.length ? [{ heading: 'shop.battleBerries' as const, entries: battle }] : []),
    ];
  });
  private readonly battleBerries = signal<readonly HeldItem[]>([]);

  protected readonly soundPacks = computed((): SoundPack[] =>
    SOUND_STYLES.map(({ id, name, description }) => ({
      id,
      name: name[this.language()],
      description: description[this.language()],
      price: this.prices.priceOf('soundStyle', id) ?? 0,
      state: this.state('soundStyle', id),
    })),
  );

  protected readonly lines = computed(() =>
    this.cart
      .lines()
      .map((line) => ({ ...this.entry(line.kind, line.id), quantity: line.quantity })),
  );

  /** The lines just paid, which stay in sight while the coins fly to them */
  protected readonly paid = signal<ReturnType<typeof this.lines>>([]);
  protected readonly paidStep = PAID_STEP_MS;
  private paidTimer: ReturnType<typeof setTimeout> | null = null;

  /** The name of the gift ball when those of the cart would not fit */
  protected readonly giftNoRoom = computed(() => {
    const owned = this.unitsOf('ball', GIFT_BALL);
    if (!this.cart.gifts() || owned + this.cart.gifts() <= ITEM_MAX) {
      return null;
    }
    return BALL_NAMES.get(GIFT_BALL)?.label[this.language()] ?? GIFT_BALL;
  });

  protected readonly balance = computed(() => this.wallet.wallet().pokedollars);
  protected readonly left = computed(() => this.balance() - this.cart.total());

  constructor() {
    // A link can open a section, as the trainer card does with `?section=card`
    const wanted = inject(ActivatedRoute).snapshot.queryParamMap.get('section');
    const page = SECTION_PAGES.findIndex((sections) => sections.some((id) => id === wanted));
    if (page >= 0) {
      this.sectionPage.set(page);
      this.section.set(wanted as ShopSection);
    }
    this.inventory.show();
    void this.prices.load();
    void loadHeldItems().then((items) =>
      this.battleBerries.set(
        items.filter(({ id, price }) => isHeldBerry(id) && !berryOf(id) && price !== null),
      ),
    );
    // What the trainer has of them is only asked for where it matters
    effect(() => {
      if (['berries', 'objects'].includes(this.section())) {
        untracked(() => this.heldItems.show());
      }
    });
    // The cart is lost with the session
    effect(() => {
      if (!this.auth.isLoggedIn()) {
        untracked(() => this.cart.clear());
      }
    });
    // An item leaves the cart once it is owned
    effect(() => {
      for (const { kind, id } of this.cart.lines()) {
        if (this.ownsItem(kind, id)) {
          untracked(() => this.cart.remove(kind, id));
        }
      }
    });
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    effect(() => {
      const dialog = this.cartDialog()?.nativeElement;
      if (dialog && !dialog.open) {
        dialog.showModal?.();
      }
    });
    inject(DestroyRef).onDestroy(() => {
      // A theme tried here is not taken away from the shop
      this.theme.stopTrying();
      if (this.paidTimer) {
        clearTimeout(this.paidTimer);
      }
    });
  }

  /** Phones show the sections in pages, and changing the page opens its first one */
  protected turnSections(): void {
    const page = (this.sectionPage() + 1) % SECTION_PAGES.length;
    this.sectionPage.set(page);
    this.section.set(SECTION_PAGES[page][0]);
  }

  protected readonly lastPage = computed(() => this.sectionPage() === SECTION_PAGES.length - 1);

  /** An item to hold the trainer has, also when a Pokémon holds it */
  private ownsItem(kind: ItemKind, id: string): boolean {
    return kind === 'held-item' && this.heldItems.owned().has(id);
  }

  protected isOwned({ kind, id }: Pick<Entry, 'kind' | 'id'>): boolean {
    if (kind === 'held-item') {
      return this.ownsItem(kind, id);
    }
    return (
      !stacks(kind) && (this.prices.priceOf(kind, id) === null || this.inventory.owns(kind, id))
    );
  }

  /** What the button of a design or a theme does now */
  protected state(kind: ItemKind, id: string): CosmeticState {
    if (!this.isOwned({ kind, id })) {
      return this.cart.quantity(kind, id) ? 'inCart' : 'add';
    }
    return this.wornOf(kind) === id ? 'inUse' : 'use';
  }

  private wornOf(kind: ItemKind): string {
    switch (kind) {
      case 'theme':
        return this.trainer.themeId();
      case 'soundStyle':
        return this.trainer.soundStyleId();
      default:
        return findCardStyle(this.trainer.cardStyleId()).id;
    }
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

  /** What the button of a design or a theme says */
  protected stateKey(state: CosmeticState) {
    const keys = { add: 'shop.add', inCart: 'shop.inCart', use: 'shop.use', inUse: 'shop.inUse' };
    return keys[state] as `shop.${'add' | 'inCart' | 'use' | 'inUse'}`;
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
    } else if (kind === 'soundStyle') {
      // What was being listened to gives way to the pack now worn
      this.sound.stopListening();
      void this.trainer.change({ soundStyle: id as SoundStyleId });
    } else if (kind === 'card-style') {
      void this.trainer.change({ cardStyle: id });
    }
  }

  /** The design on the trainer card, in the mode of the shop */
  protected tryDesign(id: string): void {
    this.card.set(id);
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

  /** Units of a ball, a berry or an item the trainer has */
  protected unitsOf(kind: ItemKind, id: string): number {
    if (kind === 'item') {
      return this.candies.quantity();
    }
    if (kind === 'ball') {
      return this.inventory.balls().get(id) ?? 0;
    }
    if (kind !== 'berry') {
      return 0;
    }
    return isAccountOnly(kind, id)
      ? (this.heldItems.owned().get(id)?.quantity ?? 0)
      : (this.inventory.berries().get(id) ?? 0);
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

  protected async buy(effect: PurchaseEffectDirective): Promise<void> {
    if (this.buying() || !this.cart.lines().length) {
      return;
    }
    this.buying.set(true);
    this.status.set(null);
    const outcome = await this.inventory.checkout(this.cart.lines(), this.cart.total());
    if (outcome.status === 'priceChanged') {
      // The new prices are on screen before the purchase can be confirmed again
      await this.prices.load();
    }
    this.buying.set(false);
    if (outcome.status === 'bought') {
      const gifts = outcome.gifts.reduce((total, { quantity }) => total + quantity, 0);
      const cosmetics = this.cart
        .lines()
        .some(({ kind }) => kind === 'card-style' || kind === 'theme' || kind === 'soundStyle');
      if (this.cart.lines().some(({ kind }) => kind === 'effect')) {
        void this.effects.load();
      }
      if (this.cart.lines().some(({ kind }) => kind === 'item')) {
        void this.candies.load();
      }
      // The bag shows them at once
      if (this.cart.lines().some(({ kind }) => kind === 'held-item' || kind === 'berry')) {
        void this.heldItems.load();
      }
      this.sendOff();
      this.cart.clear();
      this.status.set({ kind: 'bought', charged: outcome.charged, gifts, cosmetics });
      effect.play(outcome.charged);
    } else {
      if (outcome.status === 'itemLimit') {
        await this.heldItems.load();
        this.fit();
      } else if (outcome.status === 'alreadyOwned') {
        // What was got meanwhile leaves the cart
        void this.heldItems.load();
      }
      this.status.set({ kind: outcome.status });
    }
  }

  protected sectionKey(section: ShopSection) {
    return `shop.${section}` as const;
  }

  /** Keeps the lines just paid on screen until the last one has left; with calm motion they go at once */
  private sendOff(): void {
    if (this.calmMotion()) {
      return;
    }
    const lines = this.lines();
    this.paid.set(lines);
    if (this.paidTimer) {
      clearTimeout(this.paidTimer);
    }
    this.paidTimer = setTimeout(() => this.paid.set([]), PAID_MS + lines.length * PAID_STEP_MS);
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
    const price = this.prices.priceOf(kind, id) ?? 0;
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
      if (!berry) {
        return {
          kind,
          id,
          name: this.names.item(id),
          price,
          image: berrySpriteUrl(id),
          detail: itemSummary(id, this.language()),
          layout: null,
        };
      }
      return {
        kind,
        id,
        name: this.languageService.translate(berryNameKey(id)),
        price,
        image: berrySpriteUrl(id),
        detail: berryEffectText(berry, this.languageService),
        layout: null,
      };
    }
    if (kind === 'item') {
      return {
        kind,
        id,
        name: this.languageService.translate('candy.name'),
        price,
        image: CANDY_IMAGE,
        detail: null,
        layout: null,
      };
    }
    if (kind === 'held-item') {
      return {
        kind,
        id,
        name: this.names.item(id),
        price,
        image: null,
        detail: null,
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
    if (kind === 'effect') {
      const ball = effectOf(id)?.ball;
      return {
        kind,
        id,
        name: this.languageService.translate('effects.effectOf', {
          ball: ball?.label[this.language()] ?? id,
        }),
        price,
        image: ball ? ballSpriteUrl(ball) : null,
        detail: null,
        layout: null,
      };
    }
    if (kind === 'soundStyle') {
      return {
        kind,
        id,
        name: findSoundStyle(id).name[this.language()],
        price,
        image: soundStyleTape(id),
        detail: null,
        layout: null,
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
    this.cartOpen.set(true);
  }

  protected closeCart(): void {
    this.cartOpen.set(false);
  }

  /** The dialog is the whole backdrop, so a click on the dialog is a click on the backdrop */
  protected onCartClick(event: MouseEvent): void {
    if (event.target === this.cartDialog()?.nativeElement) {
      this.closeCart();
    }
  }

  /** Escape closes it like the close button */
  protected onCartCancel(event: Event): void {
    event.preventDefault();
    this.closeCart();
  }
}
