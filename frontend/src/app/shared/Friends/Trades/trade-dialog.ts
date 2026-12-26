import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { SPECIES_COUNT } from '../../../catalog/species';
import { TranslationKey } from '../../../i18n/translations';
import { PokemonCopy } from '../../../models/capture.model';
import { Friend } from '../../../models/friend.model';
import { FriendStore } from '../../../store/friend.store';
import { PokemonStore } from '../../../store/pokemon.store';
import { LeavingItemsComponent } from '../../HeldItems/leaving-items';
import { PHONE_SCREEN } from '../../phone-screen';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { SpeciesNumberPipe } from '../../SpeciesNumberPipe/species-number.pipe';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { CopyGridComponent } from './copy-grid';
import { FriendDialogComponent } from './friend-dialog';
import { MiniSpriteComponent } from './mini-sprite';
import { SpeciesNames } from './trade-names';

/** Asks a friend for a species in exchange for a copy of the Boxes, which stays reserved */
@Component({
  selector: 'app-trade-dialog',
  templateUrl: './trade-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CopyGridComponent,
    SpeciesNumberPipe,
    FriendDialogComponent,
    LeavingItemsComponent,
    MiniSpriteComponent,
    PgIconComponent,
    TranslatePipe,
  ],
})
export class TradeDialogComponent {
  private readonly friends = inject(FriendStore);
  private readonly pokemons = inject(PokemonStore).pokemons;
  protected readonly speciesCount = SPECIES_COUNT;
  protected readonly names = inject(SpeciesNames);
  protected readonly phone = inject(PHONE_SCREEN)();

  readonly friend = input.required<Friend>();
  readonly sent = output<void>();
  readonly closed = output<void>();

  protected readonly offered = signal<PokemonCopy | null>(null);
  protected readonly wanted = signal<number | null>(null);
  protected readonly search = signal('');
  protected readonly sending = signal(false);
  protected readonly error = signal<TranslationKey | null>(null);

  /** By name, or by number with or without the zeros and the # */
  protected readonly species = computed(() => {
    const text = this.search().trim().toLowerCase();
    const number = text.replace(/^#?0*/, '');
    return this.pokemons().filter(
      ({ id, name, displayName }) =>
        name.includes(text) ||
        displayName.toLowerCase().includes(text) ||
        (number !== '' && String(id).startsWith(number)),
    );
  });

  protected choose(copy: PokemonCopy | null): void {
    this.offered.set(copy);
    this.error.set(null);
  }

  protected async send(): Promise<void> {
    const copy = this.offered();
    const wanted = this.wanted();
    if (!copy || !wanted || this.sending()) {
      return;
    }
    this.sending.set(true);
    const error = await this.friends.sendTrade(this.friend().id, copy.id, wanted);
    this.sending.set(false);
    if (error) {
      this.offered.set(null);
      this.error.set(error);
    } else {
      this.sent.emit();
    }
  }
}
