import { faCartShopping } from '@fortawesome/free-solid-svg-icons/faCartShopping';
import { IconComponent } from '../../shared/Icon/icon';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { formatNumber } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CardStyle } from '../../models/trainer.model';
import { LanguageService } from '../../services/language.service';
import { CartStore } from '../../Shop/cart.store';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { InventoryStore } from '../../store/inventory.store';
import { PriceStore } from '../../store/price.store';
import { TrainerStore } from '../../store/trainer.store';
import { CARD_STYLES, findCardStyle } from '../catalog/catalog';
import { CharacterPickerComponent } from '../CharacterPicker/character-picker';
import { DesignOption, DesignSelectComponent } from './DesignSelect/design-select';
import { ClassicCardComponent } from './designs/classic-card';
import { CollectorCardComponent } from './designs/collector-card';
import { HologramCardComponent } from './designs/hologram-card';
import { JournalCardComponent } from './designs/journal-card';
import { LeaguePassCardComponent } from './designs/league-pass-card';
import { PassportCardComponent } from './designs/passport-card';
import { PixelCardComponent } from './designs/pixel-card';
import { TrainerCardDataService } from './trainer-card-data';

/** What the button over the card does in the shop with the design on it */
export type ShopAction = 'add' | 'inCart' | 'use';

/**
 * Modal with the card of the trainer, in the design they chose. Over it, in one row, the list
 * of designs, the way to the shop when one not bought is being previewed, and the X. Pressing
 * the character opens the picker.
 *
 * The shop opens it in its own mode to try a design on: every design is only previewed, and
 * the button adds the one on the card to the cart, or wears it once it is the trainer's.
 */
@Component({
  selector: 'app-trainer-card',
  templateUrl: './trainer-card.html',
  styleUrl: './trainer-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IconComponent,
    TranslatePipe,
    RouterLink,
    CharacterPickerComponent,
    DesignSelectComponent,
    ClassicCardComponent,
    JournalCardComponent,
    PassportCardComponent,
    PixelCardComponent,
    LeaguePassCardComponent,
    HologramCardComponent,
    CollectorCardComponent,
  ],
})
export class TrainerCardComponent {
  protected readonly icons = { cart: faCartShopping };
  protected readonly trainerStore = inject(TrainerStore);
  private readonly inventory = inject(InventoryStore);
  private readonly cart = inject(CartStore);
  private readonly prices = inject(PriceStore);
  private readonly cardData = inject(TrainerCardDataService);
  private readonly languageService = inject(LanguageService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly language = this.languageService.language;

  /** Opened by the shop to try designs on */
  readonly shopMode = input(false);
  /** The design the shop opens it with */
  readonly design = input<string | null>(null);
  /** On a page of its own instead of over another one: no backdrop, and no way to close it */
  readonly page = input(false);
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly pickingCharacter = signal(false);
  /** A design on the card only to see it, not saved: one not bought yet, or any in the shop */
  protected readonly preview = linkedSignal<string | null>(() =>
    this.shopMode() ? findCardStyle(this.design()).id : null,
  );
  /** A design just chosen, shown while it is saved */
  private readonly choosing = signal<string | null>(null);

  /** The design the trainer wears */
  private readonly worn = computed(() => findCardStyle(this.trainerStore.cardStyleId()));
  /** The design on the card: the one previewed, the one being saved or the one worn */
  protected readonly shown = computed(() =>
    findCardStyle(this.preview() ?? this.choosing() ?? this.worn().id),
  );
  protected readonly previewPrice = computed(() =>
    this.preview() && !this.shopMode() ? this.price(this.shown()) : null,
  );
  /** In the shop: what the button does with the design on the card; none for the one worn */
  protected readonly shopAction = computed((): ShopAction | null => {
    const style = this.shown();
    if (!this.shopMode()) {
      return null;
    }
    if (!this.owns(style)) {
      return this.cart.quantity('card-style', style.id) ? 'inCart' : 'add';
    }
    return style.id === (this.choosing() ?? this.worn().id) ? null : 'use';
  });
  protected readonly shownPrice = computed(() => this.price(this.shown()));

  protected readonly options = computed((): DesignOption[] =>
    CARD_STYLES.map((style) => ({
      style,
      price: this.priceValue(style),
      inUse: style.id === (this.choosing() ?? this.worn().id),
      locked: !this.owns(style),
    })),
  );

  protected readonly data = this.cardData.data;

  constructor() {
    // Which designs on sale have been bought, the money and the dates of the latest captures
    this.cardData.load();
    // A failure from the last time the card was open is old news
    this.trainerStore.dismissError();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      return this.page() ? dialog.show?.() : dialog.showModal?.();
    });
  }

  /** Wears a design the trainer has at once; one not bought is only previewed */
  protected async pick(id: string): Promise<void> {
    const style = findCardStyle(id);
    if (this.shopMode() || !this.owns(style)) {
      this.preview.set(style.id);
      return;
    }
    this.preview.set(null);
    await this.wear(style);
  }

  /** The button of the shop: into the cart, out of it, or on the trainer */
  protected async shopPress(): Promise<void> {
    const style = this.shown();
    const action = this.shopAction();
    if (action === 'add') {
      this.cart.add('card-style', style.id);
    } else if (action === 'inCart') {
      this.cart.remove('card-style', style.id);
    } else if (action === 'use') {
      await this.wear(style);
    }
  }

  private async wear(style: CardStyle): Promise<void> {
    if (style.id === (this.choosing() ?? this.worn().id)) {
      return;
    }
    this.trainerStore.dismissError();
    this.choosing.set(style.id);
    try {
      await this.trainerStore.change({ cardStyle: style.id });
    } finally {
      // Saved, it is the one worn now; if it failed, the old one comes back
      if (this.choosing() === style.id) {
        this.choosing.set(null);
      }
    }
  }

  protected openPicker(): void {
    this.trainerStore.dismissError();
    this.pickingCharacter.set(true);
  }

  protected closePicker(): void {
    this.trainerStore.dismissError();
    this.pickingCharacter.set(false);
    // The card cannot take the focus until the picker over it is gone
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLButtonElement>('[data-testid="change-character"]')
          ?.focus(),
      { injector: this.injector },
    );
  }

  /** The dialog covers the whole window, so a click on it is a click outside the card */
  protected onClick(event: MouseEvent): void {
    if (this.page()) {
      return;
    }
    const target = event.target as HTMLElement;
    if (target === this.dialog().nativeElement || target.dataset['backdrop'] !== undefined) {
      this.close();
    }
  }

  /** A link of the card was followed: a page has nothing to close, since the link leaves it */
  protected leave(): void {
    if (!this.page()) {
      this.close();
    }
  }

  protected close(event?: Event): void {
    // Escape: the parent removes the dialog
    event?.preventDefault();
    this.closed.emit();
  }

  private owns(style: CardStyle): boolean {
    return style.price === 0 || this.inventory.owns('card-style', style.id);
  }

  /** Written as the shop writes its prices, so both say the same */
  private price(style: CardStyle): string {
    return `₽${formatNumber(this.priceValue(style), 'en-US')}`;
  }

  private priceValue(style: CardStyle): number {
    return this.prices.priceOf('card-style', style.id) ?? style.price;
  }
}
