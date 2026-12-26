import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { CommonCatalog, loadCommonCatalog } from '../../../catalog/pokedex-catalog';
import { isLocked, PokemonCopy } from '../../../models/capture.model';
import { TradeOffer } from '../../../models/friend.model';
import { LanguageService } from '../../../services/language.service';
import { CaptureStore } from '../../../store/capture.store';
import { FriendStore } from '../../../store/friend.store';
import { LeavingItemsComponent } from '../../HeldItems/leaving-items';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { FriendDialogComponent } from './friend-dialog';
import { MiniSpriteComponent } from './mini-sprite';
import { SpeciesNames } from './trade-names';
import { TradeScene } from './trade-animation';

/** Which of the copies of the species asked for goes to the friend, to accept their trade */
@Component({
  selector: 'app-accept-dialog',
  templateUrl: './accept-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FriendDialogComponent,
    LeavingItemsComponent,
    MiniSpriteComponent,
    PgIconComponent,
    TranslatePipe,
  ],
})
export class AcceptDialogComponent {
  private readonly friends = inject(FriendStore);
  private readonly captures = inject(CaptureStore);
  private readonly language = inject(LanguageService);
  protected readonly names = inject(SpeciesNames);
  protected readonly isLocked = isLocked;

  readonly offer = input.required<TradeOffer>();
  /** The trade is done: what its animation tells */
  readonly traded = output<TradeScene>();
  readonly closed = output<void>();

  private readonly catalog = signal<CommonCatalog | null>(null);
  protected readonly sending = signal(false);
  protected readonly error = computed(() => {
    const error = this.friends.answerError();
    return error?.kind === 'trades' && error.id === this.offer().id ? error.key : null;
  });

  protected readonly copies = computed(() =>
    this.captures
      .copies()
      .filter(
        ({ teamSlot, pokemonId }) =>
          teamSlot === null && pokemonId === this.offer().wantedPokemonId,
      ),
  );
  /** The first one that can be sent, until another one is chosen or it cannot be sent any more */
  protected readonly chosen = linkedSignal<PokemonCopy[], PokemonCopy | null>({
    source: this.copies,
    computation: (copies, previous) => {
      const free = copies.filter((copy) => !isLocked(copy) && !copy.working);
      return free.find(({ id }) => id === previous?.value?.id) ?? free[0] ?? null;
    },
  });

  constructor() {
    this.captures.loadCopies();
    void loadCommonCatalog().then((catalog) => this.catalog.set(catalog));
  }

  protected abilityOf({ ability }: PokemonCopy): string {
    return this.catalog()?.abilities[ability]?.[this.language.language()] ?? '';
  }

  protected async accept(): Promise<void> {
    const copy = this.chosen();
    const offer = this.offer();
    if (!copy || this.sending()) {
      return;
    }
    this.sending.set(true);
    const received = await this.friends.acceptTrade(offer.id, copy.id);
    this.sending.set(false);
    if (received) {
      const { copy: arrived, evolvedFrom } = received;
      this.traded.emit({
        friend: offer.from.username,
        sent: { pokemonId: copy.pokemonId, shiny: !!copy.shiny },
        received: { pokemonId: evolvedFrom ?? arrived.pokemonId, shiny: !!arrived.shiny },
        evolvedTo: evolvedFrom === null ? null : arrived.pokemonId,
      });
    }
  }
}
