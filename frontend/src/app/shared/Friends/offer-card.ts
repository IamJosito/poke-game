import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { Friend, OfferedPokemon, OfferKind } from '../../models/friend.model';
import { CaptureStore } from '../../store/capture.store';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { FriendAvatarComponent } from './friend-avatar';
import { MiniSpriteComponent } from './Trades/mini-sprite';
import { SpeciesNames } from './Trades/trade-names';

/** A trade or a gift in the requests: one received, to answer it, or one sent, to cancel it */
@Component({
  selector: 'app-offer-card',
  templateUrl: './offer-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FriendAvatarComponent, MiniSpriteComponent, PgIconComponent, TranslatePipe],
  host: { class: 'block shrink-0' },
})
export class OfferCardComponent {
  private readonly captures = inject(CaptureStore);
  protected readonly names = inject(SpeciesNames);

  readonly kind = input.required<OfferKind>();
  /** Sent by the user, instead of received */
  readonly sent = input(false);
  readonly friend = input.required<Friend>();
  readonly pokemon = input.required<OfferedPokemon>();
  /** The species asked for, in a trade */
  readonly wanted = input<number | null>(null);
  /** Why it could not be answered */
  readonly error = input<TranslationKey | null>(null);
  readonly busy = input(false);
  readonly accepted = output<void>();
  /** Rejected, or cancelled when it was sent */
  readonly declined = output<void>();

  private readonly inBoxes = computed(() =>
    this.captures.copies().filter(({ teamSlot }) => teamSlot === null),
  );
  private readonly loaded = computed(
    () => !this.captures.copiesLoading() || this.captures.copies().length > 0,
  );
  /** The user has none of the species to give; the ones in the team are not sent */
  protected readonly noneToGive = computed(
    () =>
      !this.sent() &&
      this.kind() === 'trades' &&
      this.loaded() &&
      !this.inBoxes().some(({ pokemonId }) => pokemonId === this.wanted()),
  );
  protected readonly noRoom = computed(
    () =>
      !this.sent() &&
      this.kind() === 'gifts' &&
      this.inBoxes().length >= this.captures.boxes() * this.captures.boxSize(),
  );

  constructor() {
    this.captures.loadCopies();
  }
}
