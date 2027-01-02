import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  filterOf,
  heldItem,
  HeldItem,
  HeldItemFilter,
  isGlobalItem,
  isHeldBerry,
} from '../../../catalog/held-items';
import { TranslationKey } from '../../../i18n/translations';
import { PokemonCopy } from '../../../models/capture.model';
import { LanguageService } from '../../../services/language.service';
import { FriendDialogComponent } from '../../../shared/Friends/Trades/friend-dialog';
import { HeldItemFiltersComponent } from '../../../shared/HeldItems/held-item-filters';
import { HeldItemIconComponent } from '../../../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../../../shared/HeldItems/held-item-names';
import { HeldItemSlotComponent } from '../../../shared/HeldItems/held-item-slot';
import { HOLD_REASONS, HoldSummaryComponent } from '../../../shared/HeldItems/hold-summary';
import { PgIconComponent } from '../../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../../shared/TranslatePipe/translate.pipe';
import { HeldItemStore } from '../../../store/held-item.store';

/** An item or a berry of the trainer, and what giving it to the Pokémon would mean */
type Choice = {
  item: HeldItem;
  holder: PokemonCopy | null;
  quantity: number | null;
  reason: TranslationKey | null;
};

/** What a Pokémon holds from now on, among the items and berries of the trainer */
@Component({
  selector: 'app-item-picker',
  templateUrl: './item-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FriendDialogComponent,
    HeldItemFiltersComponent,
    HeldItemIconComponent,
    HeldItemSlotComponent,
    HoldSummaryComponent,
    PgIconComponent,
    TranslatePipe,
  ],
})
export class ItemPickerComponent {
  protected readonly store = inject(HeldItemStore);
  protected readonly names = inject(HeldItemNames);
  private readonly language = inject(LanguageService);

  readonly copy = input.required<PokemonCopy>();
  /** The item it holds now */
  readonly equipped = output<string>();
  readonly closed = output<void>();

  protected readonly filter = signal<HeldItemFilter>('all');
  protected readonly search = signal('');
  protected readonly error = signal<TranslationKey | null>(null);
  private readonly chosenId = signal<string | null>(null);

  /** The berries first, and then the rest, as the catalog has them */
  protected readonly choices = computed((): Choice[] => {
    const owned = [...this.store.owned().values()].flatMap(({ id, quantity }): Choice[] => {
      const item = heldItem(id);
      const { problem } = this.store.plan(this.copy(), id);
      return item && !isGlobalItem(id)
        ? [
            {
              item,
              holder: this.store.holders().get(id)?.[0] ?? null,
              quantity: isHeldBerry(id) ? quantity : null,
              reason: problem && HOLD_REASONS[problem],
            },
          ]
        : [];
    });
    return [
      ...owned.filter(({ item }) => isHeldBerry(item.id)),
      ...owned.filter(({ item }) => !isHeldBerry(item.id)),
    ];
  });

  /** A search looks in every family */
  protected readonly visible = computed(() => {
    const text = this.search().trim().toLowerCase();
    const filter = this.filter();
    return this.choices().filter(({ item }) =>
      text
        ? item.name[this.language.language()].toLowerCase().includes(text)
        : filter === 'all' || filterOf(item) === filter,
    );
  });

  /** It stays chosen under another filter, as long as it can be equipped */
  protected readonly chosen = computed(
    () =>
      this.choices().find(({ item, reason }) => !reason && item.id === this.chosenId())?.item ??
      null,
  );

  protected choose(id: string): void {
    this.chosenId.set(id);
    this.error.set(null);
  }

  protected filterBy(filter: HeldItemFilter): void {
    this.filter.set(filter);
    this.search.set('');
  }

  protected async equip(): Promise<void> {
    const item = this.chosen();
    if (!item || this.store.saving()) {
      return;
    }
    const error = await this.store.hold(this.copy(), item.id);
    if (error) {
      this.error.set(error);
    } else {
      this.equipped.emit(item.id);
    }
  }
}
