import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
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
import { CardStyle } from '../../models/trainer.model';
import { LanguageService } from '../../services/language.service';
import { formatAmount } from '../../shared/Reputation/format-amount';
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
 * Dialog the shop opens to try a design on: whatever is chosen is only previewed, and the button
 * adds the one on the card to the cart, or wears it once it is the trainer's.
 */
@Component({
  selector: 'app-trainer-card',
  templateUrl: './trainer-card.html',
  styleUrl: './trainer-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PgIconComponent,
    TranslatePipe,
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
  protected readonly trainerStore = inject(TrainerStore);
  private readonly inventory = inject(InventoryStore);
  private readonly cart = inject(CartStore);
  private readonly prices = inject(PriceStore);
  private readonly cardData = inject(TrainerCardDataService);
  private readonly languageService = inject(LanguageService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly language = this.languageService.language;

  /** The design the shop opens it with */
  readonly design = input<string | null>(null);
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly pickingCharacter = signal(false);
  /** The design on the card only to see it */
  protected readonly preview = linkedSignal<string>(() => findCardStyle(this.design()).id);
  /** A design just chosen, shown while it is saved */
  private readonly choosing = signal<string | null>(null);

  /** The design the trainer wears */
  private readonly worn = computed(() => findCardStyle(this.trainerStore.cardStyleId()));
  /** The design on the card */
  protected readonly shown = computed(() => findCardStyle(this.preview()));
  /** What the button does with the design on the card; none for the one worn */
  protected readonly shopAction = computed((): ShopAction | null => {
    const style = this.shown();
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
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected pick(id: string): void {
    this.preview.set(findCardStyle(id).id);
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
    const target = event.target as HTMLElement;
    if (target === this.dialog().nativeElement || target.dataset['backdrop'] !== undefined) {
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
    return `₽${formatAmount(this.priceValue(style), this.language())}`;
  }

  private priceValue(style: CardStyle): number {
    return this.prices.priceOf('card-style', style.id) ?? style.price;
  }
}
