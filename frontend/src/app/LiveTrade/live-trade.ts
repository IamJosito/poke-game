import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';
import { loadCatalog, PokedexCatalog } from '../catalog/pokedex-catalog';
import { PokemonCopy } from '../models/capture.model';
import { LanguageService } from '../services/language.service';
import { CopyGridComponent } from '../shared/Friends/Trades/copy-grid';
import { MiniSpriteComponent } from '../shared/Friends/Trades/mini-sprite';
import { TradeAnimationComponent, TradeScene } from '../shared/Friends/Trades/trade-animation';
import { SpeciesNames } from '../shared/Friends/Trades/trade-names';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { PageClock } from '../shared/Standby/page-clock';
import { StandbyService } from '../shared/Standby/standby.service';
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
    CopyGridComponent,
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
  private readonly standby = inject(StandbyService);
  private readonly window = inject(DOCUMENT).defaultView;
  protected readonly names = inject(SpeciesNames);
  protected readonly phone = inject(PHONE_SCREEN)();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly catalog = signal<PokedexCatalog | null>(null);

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

  constructor() {
    void loadCatalog().then((catalog) => this.catalog.set(catalog));
    // A link of the menu leaves the trade, and then the page it was over is asked as always
    let away = false;
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe(({ navigationTrigger }) => {
        // The one of the entry added below is not a way out of the page
        if (navigationTrigger !== 'popstate') {
          away = true;
          this.leave();
        }
      });

    let release: () => void = () => undefined;
    let popped = false;
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      release = this.standby.hold(dialog);
      // Over any dialog the page had open. `showModal` is missing in the test DOM
      dialog.showModal?.();
      // Not on «Back»: a key meant for the game under it would call the trade off
      dialog.focus();
      // The «back» of the browser leaves the room, not the page: it goes to this same address
      this.window?.history.pushState(this.window.history.state, '');
      this.window?.addEventListener('popstate', back);
    });
    const back = () => {
      popped = true;
      this.leave();
    };
    inject(DestroyRef).onDestroy(() => {
      this.window?.removeEventListener('popstate', back);
      // The focus goes back to where it was
      this.dialog().nativeElement.close?.();
      release();
      if (!popped && !away) {
        this.window?.history.back();
      }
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
