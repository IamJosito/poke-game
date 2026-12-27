import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { battleSprite } from '../../../Battle/battle-view';
import { TranslationKey } from '../../../i18n/translations';
import { PokemonCopy } from '../../../models/capture.model';
import { Friend } from '../../../models/friend.model';
import { CaptureStore } from '../../../store/capture.store';
import { FriendStore } from '../../../store/friend.store';
import { LeavingItemsComponent } from '../../HeldItems/leaving-items';
import { PHONE_SCREEN } from '../../phone-screen';
import { PgIconComponent } from '../../PgIcon/pg-icon';
import { TranslatePipe } from '../../TranslatePipe/translate.pipe';
import { CopyGridComponent } from './copy-grid';
import { FriendDialogComponent } from './friend-dialog';
import { SpeciesNames } from './trade-names';

/** Gives a friend a copy of the Boxes, which stays reserved until they decide */
@Component({
  selector: 'app-gift-dialog',
  template: `
    <app-friend-dialog
      [heading]="'friends.giftTitle' | translate: { name: friend().username }"
      [width]="720"
      (closed)="closed.emit()"
      data-testid="gift-dialog"
    >
      <div class="min-h-0 md:!grid md:grid-cols-[minmax(0,1fr)_220px] md:!gap-4">
        <section class="flex min-w-0 shrink-0 flex-col gap-2">
          <h3>{{ 'friends.chooseGift' | translate }}</h3>
          <app-copy-grid
            [height]="phone ? 300 : 326"
            [slotHeight]="88"
            [spriteSize]="46"
            [selected]="chosen()"
            (selectedChange)="choose($event)"
          />
        </section>
        <div
          class="pg-well flex shrink-0 items-center justify-center max-md:h-28 max-md:gap-4 md:h-[388px] md:flex-col md:gap-2 md:text-center"
          data-testid="gift-preview"
        >
          @if (chosen(); as copy) {
            <img
              [src]="sprite()"
              alt=""
              class="pg-pixel h-[88px] max-w-[110px] object-contain md:h-[150px] md:max-w-[180px]"
            />
            <div>
              <h2>{{ names.of(copy.pokemonId) }}</h2>
              <p class="pg-mut tabular-nums">
                {{ 'friends.levelFor' | translate: { level: copy.level, name: friend().username } }}
              </p>
            </div>
          }
        </div>
        <app-leaving-items
          class="md:col-span-2"
          [copies]="chosen() ? [chosen()!] : []"
          [travels]="true"
        />
        <div class="flex shrink-0 items-start md:col-span-2 md:h-10">
          @if (error() ?? (last() ? 'friends.lastPokemon' : null); as message) {
            <p class="pg-tag pg-rd" style="white-space: normal; border-radius: 8px" role="alert">
              {{ message | translate }}
            </p>
          } @else {
            <p class="pg-mut">{{ 'friends.giftText' | translate: { name: friend().username } }}</p>
          }
        </div>
      </div>
      <button
        dialogFooter
        type="button"
        class="pg-btn max-md:min-h-12 max-md:flex-1 max-md:!px-2.5"
        [disabled]="!chosen() || last() || sending()"
        (click)="send()"
        data-testid="send-gift"
      >
        <app-pg-icon name="gift" [size]="18" />
        {{ 'friends.sendGift' | translate }}
      </button>
    </app-friend-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CopyGridComponent,
    FriendDialogComponent,
    LeavingItemsComponent,
    PgIconComponent,
    TranslatePipe,
  ],
})
export class GiftDialogComponent {
  private readonly friends = inject(FriendStore);
  private readonly captures = inject(CaptureStore);
  protected readonly names = inject(SpeciesNames);
  protected readonly phone = inject(PHONE_SCREEN)();

  readonly friend = input.required<Friend>();
  readonly sent = output<void>();
  readonly closed = output<void>();

  protected readonly chosen = signal<PokemonCopy | null>(null);
  protected readonly sending = signal(false);
  protected readonly error = signal<TranslationKey | null>(null);
  /** Giving it would leave the account with no Pokémon, which the server does not allow */
  protected readonly last = computed(() => {
    const copy = this.chosen();
    return !!copy && this.captures.leavesNone([copy]);
  });
  protected readonly sprite = computed(() => {
    const copy = this.chosen();
    return copy ? battleSprite(copy.pokemonId, { shiny: !!copy.shiny }) : '';
  });

  protected choose(copy: PokemonCopy | null): void {
    this.chosen.set(copy);
    this.error.set(null);
  }

  protected async send(): Promise<void> {
    const copy = this.chosen();
    if (!copy || this.sending()) {
      return;
    }
    this.sending.set(true);
    const error = await this.friends.sendGift(this.friend().id, copy.id);
    this.sending.set(false);
    if (error) {
      this.chosen.set(null);
      this.error.set(error);
    } else {
      this.sent.emit();
    }
  }
}
