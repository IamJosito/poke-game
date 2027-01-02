import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CardStyle } from '../models/trainer.model';
import { CartStore } from '../Shop/cart.store';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { InventoryStore } from '../store/inventory.store';
import { PriceStore } from '../store/price.store';
import { ShinyShopStore } from '../store/shiny-shop.store';
import { TrainerStore } from '../store/trainer.store';
import { SparkleComponent } from '../shared/Sparkle/sparkle';
import { LanguageService } from '../services/language.service';
import { formatAmount } from '../shared/Reputation/format-amount';
import {
  CARD_STYLES,
  findCardStyle,
  SHINY_CARD_STYLE,
  SHINY_STYLE_UPGRADE,
} from './catalog/catalog';
import { DesignSwatchComponent } from './DesignSwatch/design-swatch';
import { TrainerCardDataService } from './TrainerCard/trainer-card-data';

/** What the button of a design says and does */
type DesignState = 'inUse' | 'use' | 'add' | 'inCart' | 'locked';

/** Screen where the design of the trainer card is chosen, at /card/designs */
@Component({
  selector: 'app-card-designs-page',
  template: `
    <app-screen [heading]="'trainer.chooseDesign' | translate" backLink="/card">
      <p screenSubtitle class="pg-mut m-0">{{ 'trainer.designsNote' | translate }}</p>
      <div class="h-full overflow-y-auto p-3 md:px-6 md:pb-5 md:pt-3.5">
        <p class="m-0 h-6 truncate text-center font-bold" role="alert">
          @if (trainerStore.saveError(); as error) {
            {{ error | translate }}
          }
        </p>
        <ul class="m-0 grid list-none grid-cols-2 gap-3.5 p-[3px] md:grid-cols-4">
          @for (option of options(); track option.style.id) {
            <li
              class="pg-card flex min-w-0 flex-col gap-2 !p-2.5"
              [class.pg-sel]="option.state === 'inUse'"
              [attr.data-design]="option.style.id"
            >
              <app-design-swatch
                class="h-[88px] md:h-[120px]"
                [layout]="option.style.layout"
                [sprite]="data().sprite.url"
                [name]="data().name"
              />
              <div class="flex min-h-[22px] items-center justify-between gap-2">
                <h3 class="m-0 min-w-0 text-base font-bold leading-tight">
                  {{ option.style.name[language()] }}
                </h3>
                @if (option.state === 'inUse') {
                  <span class="pg-tag pg-gr">{{ 'shop.inUse' | translate }}</span>
                } @else if (option.state === 'locked') {
                  <app-sparkle [size]="16" />
                } @else if (option.state === 'use') {
                  <b class="text-sm">{{ 'shop.owned' | translate }}</b>
                } @else {
                  <b class="whitespace-nowrap tabular-nums" data-price>{{ option.price }}</b>
                }
              </div>
              @if (option.state === 'locked') {
                <p class="pg-mut m-0 text-sm font-bold leading-tight" data-locked>
                  {{ 'shinyStyle.locked' | translate }}
                </p>
                @if (shopOpen()) {
                  <a class="pg-btn pg-s pg-full pg-lt mt-auto" routerLink="/shop/tokens">
                    {{ 'shinyStyle.toShop' | translate }}
                  </a>
                }
              } @else {
                <button
                  type="button"
                  class="pg-btn pg-s pg-full mt-auto"
                  [class.pg-lt]="option.state !== 'inUse'"
                  [disabled]="option.state === 'inUse'"
                  [attr.aria-pressed]="option.state === 'inCart' ? true : null"
                  [attr.data-action]="option.state"
                  (click)="press(option.style, option.state)"
                >
                  {{ labels[option.state] | translate }}
                </button>
              }
            </li>
          }
        </ul>
      </div>
    </app-screen>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ScreenComponent, TranslatePipe, DesignSwatchComponent, RouterLink, SparkleComponent],
})
export class CardDesignsPageComponent {
  protected readonly trainerStore = inject(TrainerStore);
  private readonly inventory = inject(InventoryStore);
  private readonly cart = inject(CartStore);
  private readonly shinyShop = inject(ShinyShopStore);
  private readonly prices = inject(PriceStore);
  private readonly cardData = inject(TrainerCardDataService);
  protected readonly language = inject(LanguageService).language;

  protected readonly data = this.cardData.data;
  protected readonly labels = {
    inUse: 'shop.inUse',
    use: 'shop.use',
    add: 'trainer.addToCart',
    inCart: 'shop.inCart',
  } as const;

  /** A design just chosen, shown while it is saved */
  private readonly choosing = signal<string | null>(null);
  private readonly worn = computed(
    () => this.choosing() ?? findCardStyle(this.trainerStore.cardStyleId()).id,
  );

  /** Whether the door of the shiny token shop is there to go through */
  protected readonly shopOpen = computed(() => this.shinyShop.open());

  protected readonly options = computed(() =>
    [...CARD_STYLES, SHINY_CARD_STYLE].map((style) => ({
      style,
      state: this.stateOf(style),
      price: `₽${formatAmount(this.prices.priceOf('card-style', style.id) ?? style.price, this.language())}`,
    })),
  );

  constructor() {
    // Which designs on sale have been bought
    this.cardData.load();
    void this.shinyShop.load();
    // A failure from the last time is old news
    this.trainerStore.dismissError();
  }

  protected async press(style: CardStyle, state: DesignState): Promise<void> {
    if (state === 'add') {
      this.cart.add('card-style', style.id);
    } else if (state === 'inCart') {
      this.cart.remove('card-style', style.id);
    } else if (state === 'use') {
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
  }

  private stateOf(style: CardStyle): DesignState {
    if (style === SHINY_CARD_STYLE && !this.shinyShop.has(SHINY_STYLE_UPGRADE)) {
      return 'locked';
    }
    if (style.price !== 0 && !this.inventory.owns('card-style', style.id)) {
      return this.cart.quantity('card-style', style.id) ? 'inCart' : 'add';
    }
    return style.id === this.worn() ? 'inUse' : 'use';
  }
}
