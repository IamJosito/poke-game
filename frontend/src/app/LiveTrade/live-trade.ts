import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { CommonCatalog, loadCommonCatalog } from '../catalog/pokedex-catalog';
import { TranslationKey } from '../i18n/translations';
import { PokemonCopy } from '../models/capture.model';
import { LanguageService } from '../services/language.service';
import { BoldTextComponent } from '../shared/BoldText/bold-text';
import { CopyGridComponent } from '../shared/Friends/Trades/copy-grid';
import { MiniSpriteComponent } from '../shared/Friends/Trades/mini-sprite';
import { TradeAnimationComponent, TradeScene } from '../shared/Friends/Trades/trade-animation';
import { SpeciesNames } from '../shared/Friends/Trades/trade-names';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../shared/HeldItems/held-item-names';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { overPage } from '../shared/Standby/over-page';
import { PageClock } from '../shared/Standby/page-clock';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { CaptureStore } from '../store/capture.store';
import { LiveTradeStore } from '../store/live-trade.store';

/**
 * The room of a trade with a friend who is there, and its animation. It is not a route: it goes
 * over the page, which waits as it was and is there again on leaving.
 */
@Component({
  selector: 'app-live-trade',
  templateUrl: './live-trade.html',
  styleUrl: './live-trade.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BoldTextComponent,
    CopyGridComponent,
    HeldItemIconComponent,
    MiniSpriteComponent,
    NgTemplateOutlet,
    PgIconComponent,
    ScreenComponent,
    TradeAnimationComponent,
    TranslatePipe,
  ],
  // The clock of the page stops; what is in here goes on
  providers: [PageClock],
})
export class LiveTradeComponent {
  protected readonly store = inject(LiveTradeStore);
  private readonly captures = inject(CaptureStore);
  private readonly language = inject(LanguageService);
  protected readonly names = inject(SpeciesNames);
  private readonly itemNames = inject(HeldItemNames);
  protected readonly phone = inject(PHONE_SCREEN)();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly catalog = signal<CommonCatalog | null>(null);

  /** The last one stays under the animation */
  protected readonly table = linkedSignal<
    ReturnType<typeof this.store.table>,
    ReturnType<typeof this.store.table>
  >({
    source: this.store.table,
    computation: (table, previous) => table ?? previous?.value ?? null,
  });
  protected readonly friend = computed(
    () => (this.store.traded() ?? this.table())?.friend.username ?? '',
  );
  /** The copy on the table, or the one just chosen until the server answers */
  protected readonly chosen = linkedSignal<PokemonCopy | null>(() => {
    const id = this.table()?.mine.pokemon?.copyId;
    return this.captures.copies().find((copy) => copy.id === id) ?? null;
  });
  protected readonly ready = computed(() => {
    const table = this.table();
    return (
      !!table?.mine.pokemon &&
      !!table.theirs.pokemon &&
      !table.mine.confirmed &&
      this.store.connected()
    );
  });
  protected readonly scene = computed((): TradeScene | null => {
    const traded = this.store.traded();
    if (!traded) {
      return null;
    }
    const { friend, sent, received } = traded;
    const { copy, evolvedFrom } = received;
    return {
      friend: friend.username,
      sent: { pokemonId: sent.pokemonId, shiny: sent.shiny },
      received: { pokemonId: evolvedFrom ?? copy.pokemonId, shiny: !!copy.shiny },
      evolvedTo: evolvedFrom === null ? null : copy.pokemonId,
    };
  });

  /** The items stay with their owners, which is said by name once it is known which ones */
  protected readonly itemsNote = computed(
    (): { key: TranslationKey; params: Record<string, string> } => {
      const mine = this.chosen()?.heldItem;
      const theirs = this.table()?.theirs?.pokemon;
      if (!mine) {
        return { key: 'heldItems.liveNone', params: {} };
      }
      const item = this.itemNames.item(mine);
      return this.phone || !theirs
        ? { key: 'heldItems.liveShort', params: { item } }
        : {
            key: 'heldItems.live',
            params: { item, pokemon: this.names.of(theirs.pokemonId), friend: this.friend() },
          };
    },
  );

  constructor() {
    void loadCommonCatalog().then((catalog) => this.catalog.set(catalog));
    overPage(this.dialog, () => {
      this.leave();
      return true;
    });
  }

  protected abilityOf(ability: string): string {
    return this.catalog()?.abilities[ability]?.[this.language.language()] ?? '';
  }

  protected offer(copy: PokemonCopy | null): void {
    if (copy && copy.id !== this.table()?.mine.pokemon?.copyId) {
      this.chosen.set(copy);
      this.store.offer(copy.id);
    }
  }

  /** Calls the trade off, or just closes the animation when it is done */
  protected leave(): void {
    if (this.store.traded()) {
      this.store.finish();
    } else {
      this.store.cancel();
    }
  }

  protected onEscape(event: Event): void {
    // Only its own: the event of a dialog opened over it bubbles up in some browsers
    if (event.target === event.currentTarget) {
      event.preventDefault();
      this.leave();
    }
  }
}
