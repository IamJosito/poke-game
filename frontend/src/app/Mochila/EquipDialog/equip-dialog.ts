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
import { TranslationKey } from '../../i18n/translations';
import { PokemonCopy } from '../../models/capture.model';
import { FriendDialogComponent } from '../../shared/Friends/Trades/friend-dialog';
import { MiniSpriteComponent } from '../../shared/Friends/Trades/mini-sprite';
import { HeldItemIconComponent } from '../../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../../shared/HeldItems/held-item-names';
import { HOLD_REASONS, HoldSummaryComponent } from '../../shared/HeldItems/hold-summary';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { CaptureStore } from '../../store/capture.store';
import { HeldItemStore } from '../../store/held-item.store';

type Place = 'team' | 'box';

/** Which Pokémon, of the team or of the Boxes, holds an item of the bag from now on */
@Component({
  selector: 'app-equip-dialog',
  templateUrl: './equip-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FriendDialogComponent,
    HeldItemIconComponent,
    HoldSummaryComponent,
    MiniSpriteComponent,
    PgIconComponent,
    TranslatePipe,
  ],
})
export class EquipDialogComponent {
  private readonly captures = inject(CaptureStore);
  protected readonly store = inject(HeldItemStore);
  protected readonly names = inject(HeldItemNames);

  readonly itemId = input.required<string>();
  /** The copy that holds the item now */
  readonly equipped = output<PokemonCopy>();
  readonly closed = output<void>();

  protected readonly places: readonly { id: Place; key: TranslationKey }[] = [
    { id: 'team', key: 'heldItems.team' },
    { id: 'box', key: 'heldItems.box' },
  ];
  /** Without a team, the Boxes are what there is to choose from */
  protected readonly place = signal<Place>(
    this.captures.copies().some(({ teamSlot }) => teamSlot !== null) ? 'team' : 'box',
  );
  protected readonly error = signal<TranslationKey | null>(null);

  protected readonly rows = computed(() => {
    const inTeam = this.place() === 'team';
    return this.captures
      .copies()
      .filter(({ teamSlot }) => (teamSlot !== null) === inTeam)
      .map((copy) => {
        const { problem } = this.store.plan(copy, this.itemId());
        return { copy, reason: problem && HOLD_REASONS[problem] };
      });
  });

  /** The first one that can hold it, until another one is chosen */
  protected readonly chosen = linkedSignal<
    typeof this.rows extends () => infer R ? R : never,
    PokemonCopy | null
  >({
    source: this.rows,
    computation: (rows, previous) => {
      const free = rows.filter(({ reason }) => !reason).map(({ copy }) => copy);
      return free.find(({ id }) => id === previous?.value?.id) ?? free[0] ?? null;
    },
  });

  protected choose(copy: PokemonCopy): void {
    this.chosen.set(copy);
    this.error.set(null);
  }

  protected async equip(): Promise<void> {
    const copy = this.chosen();
    if (!copy || this.store.saving()) {
      return;
    }
    const error = await this.store.hold(copy, this.itemId());
    if (error) {
      this.error.set(error);
    } else {
      this.equipped.emit(copy);
    }
  }
}
