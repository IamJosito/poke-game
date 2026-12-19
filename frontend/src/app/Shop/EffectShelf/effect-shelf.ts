import { DecimalPipe, NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ballSpriteUrl } from '../../Minigames/CircleCatch/balls/ball-catalog';
import { ballEffects } from '../../Minigames/CircleCatch/BallDialog/ball-effects';
import { TranslationKey } from '../../i18n/translations';
import { LanguageService } from '../../services/language.service';
import { FilterChipsComponent } from '../../shared/FilterChips/filter-chips';
import { ThrowPreviewComponent } from '../../shared/ThrowPreview/throw-preview';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../../store/auth.store';
import { EffectStore } from '../../store/effect.store';
import { PriceStore } from '../../store/price.store';
import { CartStore } from '../cart.store';
import { EFFECT_LEVELS, EFFECTS, LEVEL_TINTS, ThrowEffect } from '../effect-catalog';

/** What the button of an effect does: into the cart, out of it, nothing because it is the account's */
export type EffectState = 'add' | 'get' | 'inCart' | 'owned' | 'inUse';

/** The shelf of the throw effects: each is bought once and then used on any type of ball */
@Component({
  selector: 'app-effect-shelf',
  templateUrl: './effect-shelf.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    DecimalPipe,
    NgOptimizedImage,
    FilterChipsComponent,
    ThrowPreviewComponent,
  ],
  host: { class: 'flex min-w-0 flex-col gap-3 md:flex-row md:items-start' },
})
export class EffectShelfComponent {
  protected readonly auth = inject(AuthStore);
  protected readonly effects = inject(EffectStore);
  protected readonly cart = inject(CartStore);
  private readonly prices = inject(PriceStore);
  private readonly languages = inject(LanguageService);
  private readonly language = this.languages.language;

  protected readonly spriteUrl = ballSpriteUrl;
  protected readonly tints = LEVEL_TINTS;
  protected readonly filter = signal('all');
  protected readonly replay = signal(0);
  protected readonly selectedId = signal(EFFECTS[0].id);

  protected readonly filters = computed(() => [
    { id: 'all', label: this.languages.translate('effects.all') },
    ...EFFECT_LEVELS.map((level) => ({
      id: `${level}`,
      label: this.languages.translate('effects.levelN', { level }),
    })),
  ]);

  protected readonly selected = computed(
    () => EFFECTS.find(({ id }) => id === this.selectedId()) ?? EFFECTS[0],
  );
  protected readonly detail = computed(() => this.describe(this.selected()));

  protected readonly items = computed(() => {
    const filter = this.filter();
    return EFFECTS.filter(({ level }) => filter === 'all' || `${level}` === filter).map((effect) =>
      this.describe(effect),
    );
  });

  constructor() {
    this.effects.show();
  }

  protected state({ id, level }: ThrowEffect): EffectState {
    if (this.effects.owned().has(id)) {
      return [...this.effects.chosen().values()].includes(id) ? 'inUse' : 'owned';
    }
    if (this.cart.quantity('effect', id)) {
      return 'inCart';
    }
    return level === 0 ? 'get' : 'add';
  }

  /** Puts the effect in the cart, or takes it out */
  protected press(effect: ThrowEffect): void {
    const state = this.state(effect);
    if (state === 'add' || state === 'get') {
      this.cart.add('effect', effect.id);
    } else if (state === 'inCart') {
      this.cart.remove('effect', effect.id);
    }
  }

  protected select(effect: ThrowEffect): void {
    this.selectedId.set(effect.id);
    this.replay.update((count) => count + 1);
  }

  private describe(effect: ThrowEffect) {
    const [flight, impact, burst] = ballEffects(effect.ball.animation).filter(
      ({ kind }) => kind !== 'trail',
    );
    const name = (style: { nameKey: TranslationKey }) => this.languages.translate(style.nameKey);
    return {
      effect,
      state: this.state(effect),
      ballName: effect.ball.label[this.language()],
      price: this.prices.priceOf('effect', effect.id) ?? effect.price,
      flight: name(flight),
      impact: name(impact),
      burst: name(burst),
    };
  }
}
