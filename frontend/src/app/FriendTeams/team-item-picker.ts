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
import {
  filterOf,
  HeldItem,
  HeldItemFilter,
  loadHeldItems,
  raresFirst,
} from '../catalog/held-items';
import { LanguageService } from '../services/language.service';
import { FriendDialogComponent } from '../shared/Friends/Trades/friend-dialog';
import { HeldItemFiltersComponent } from '../shared/HeldItems/held-item-filters';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { HeldItemNames } from '../shared/HeldItems/held-item-names';
import { HeldItemSlotComponent } from '../shared/HeldItems/held-item-slot';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
// The ones that would do nothing in an even battle; a backend test checks the server refuses the same
import leftOutItems from './left-out-items.json';

const LEFT_OUT: ReadonlySet<string> = new Set(leftOutItems);

/** Without accents nor capitals, so «baya caoca» and «cinta eleccion» find theirs */
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
}

/**
 * Modal to choose what a Pokémon of a team for the even battles holds, among all the items there
 * are. Those of the rest of the team show greyed out.
 */
@Component({
  selector: 'app-team-item-picker',
  templateUrl: './team-item-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FriendDialogComponent,
    HeldItemFiltersComponent,
    HeldItemIconComponent,
    HeldItemSlotComponent,
    PgIconComponent,
    TranslatePipe,
  ],
})
export class TeamItemPickerComponent {
  protected readonly names = inject(HeldItemNames);
  private readonly language = inject(LanguageService);

  /** Who is going to hold it */
  readonly name = input.required<string>();
  readonly current = input<string | null>(null);
  /** Who holds each item of the rest of the team */
  readonly holders = input<ReadonlyMap<string, string>>(new Map());
  readonly picked = output<string | null>();
  readonly closed = output<void>();

  protected readonly items = signal<readonly HeldItem[] | null>(null);
  protected readonly filter = signal<HeldItemFilter>('all');
  protected readonly search = signal('');
  protected readonly chosen = linkedSignal(() => this.current());

  /** A search looks in every family */
  protected readonly visible = computed(() => {
    const text = plain(this.search());
    const filter = this.filter();
    const holders = this.holders();
    return (this.items() ?? [])
      .filter((item) =>
        text
          ? plain(item.name[this.language.language()]).includes(text)
          : filter === 'all' || filterOf(item) === filter,
      )
      .map(({ id }) => {
        const holder = holders.get(id);
        return {
          id,
          reason:
            holder === undefined
              ? null
              : this.language.translate('heldItems.heldByName', { holder }),
        };
      });
  });

  constructor() {
    void loadHeldItems().then((all) =>
      this.items.set(raresFirst(all.filter(({ id }) => !LEFT_OUT.has(id)))),
    );
  }

  protected filterBy(filter: HeldItemFilter): void {
    this.filter.set(filter);
    this.search.set('');
  }
}
