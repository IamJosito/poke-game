import { DecimalPipe } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { BALLS, ballSpriteUrl } from '../../../Minigames/CircleCatch/balls/ball-catalog';
import { Notice } from '../../../models/notice.model';
import { LanguageService } from '../../../services/language.service';
import { PokemonStore } from '../../../store/pokemon.store';
import { shinySpriteUrl, spriteUrl } from '../../../transformer/pokemon.transformer';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { berryNameKey } from '../../Wallet/ActiveBerry/active-berry';
import { BERRIES, berrySpriteUrl } from '../../Wallet/berries';
import { workshopItemImage, workshopItemName } from '../../../Workshop/workshop-items';

/** One line of the gift: an item, a currency or a Pokémon, with how many came */
export type GiftLine = {
  key: string;
  name: string;
  /** Picture of the item or the Pokémon; the currencies show their symbol instead */
  sprite: string | null;
  symbol: string | null;
  quantity: number;
  shiny: boolean;
};

/** Modal with everything an admin gave the account, every pending gift together */
@Component({
  selector: 'app-gift-notice',
  templateUrl: './gift-notice.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, DecimalPipe],
})
export class GiftNoticeComponent {
  private readonly languageService = inject(LanguageService);
  private readonly pokemonStore = inject(PokemonStore);

  readonly notices = input.required<readonly Notice[]>();
  readonly closed = output<void>();

  /** The same thing given twice shows once, with both amounts added up */
  protected readonly lines = computed((): GiftLine[] => {
    const lines = new Map<string, GiftLine>();
    for (const notice of this.notices()) {
      const line = this.lineOf(notice);
      if (!line) {
        continue;
      }
      const same = lines.get(line.key);
      lines.set(line.key, same ? { ...same, quantity: same.quantity + line.quantity } : line);
    }
    return [...lines.values()];
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  /** Escape closes it too, as reading it is all there is to do */
  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }

  private lineOf({ itemId, currency, pokemonId, shiny, quantity }: Notice): GiftLine | null {
    const amount = quantity ?? 1;
    if (itemId) {
      const ball = BALLS.find(({ name }) => name === itemId);
      const berry = BERRIES.some(({ id }) => id === itemId);
      const item = workshopItemName(itemId, this.languageService);
      return {
        key: `item:${itemId}`,
        name: ball
          ? ball.label[this.languageService.language()]
          : berry
            ? this.languageService.translate(berryNameKey(itemId))
            : (item ?? itemId),
        sprite: ball
          ? ballSpriteUrl(ball)
          : berry
            ? berrySpriteUrl(itemId)
            : item
              ? workshopItemImage(itemId)
              : null,
        symbol: null,
        quantity: amount,
        shiny: false,
      };
    }
    if (currency === 'pokedollars' || currency === 'shinyTokens') {
      return {
        key: `currency:${currency}`,
        name: this.languageService.translate(`wallet.${currency}` as const),
        sprite: null,
        symbol: currency === 'pokedollars' ? '₽' : '✦',
        quantity: amount,
        shiny: false,
      };
    }
    if (pokemonId) {
      const pokemon = this.pokemonStore.pokemons().find(({ id }) => id === pokemonId);
      return {
        key: `pokemon:${pokemonId}:${!!shiny}`,
        name: pokemon?.displayName ?? `#${String(pokemonId).padStart(3, '0')}`,
        sprite: shiny ? shinySpriteUrl(pokemonId) : spriteUrl(pokemonId),
        symbol: null,
        quantity: amount,
        shiny: !!shiny,
      };
    }
    return null;
  }
}
