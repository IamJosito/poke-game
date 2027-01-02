import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { loadHeldItems } from '../../catalog/held-items';
import { PokemonCopy, TEAM_SIZE } from '../../models/capture.model';
import { LanguageService } from '../../services/language.service';
import { CaptureStore } from '../../store/capture.store';
import { MiniSpriteComponent } from '../Friends/Trades/mini-sprite';
import { SpeciesNames } from '../Friends/Trades/trade-names';
import { HeldItemNames } from '../HeldItems/held-item-names';
import { PgIconComponent } from '../PgIcon/pg-icon';
import { PHONE_SCREEN } from '../phone-screen';
import { SpriteListDirective, SpritePlaceDirective } from '../SpriteList/sprite-list';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { firstChoice, Refusal, refusalOf, sameItem } from './team-rules';

/** What a screen reader says of those that cannot go */
const LABELS = {
  tooLow: 'teamPicker.copyLow',
  isWorking: 'teamPicker.copyWorking',
  isAtDaycare: 'teamPicker.copyAtDaycare',
  isReserved: 'teamPicker.copyReserved',
} as const satisfies Record<Refusal, TranslationKey>;

/** The page of the Boxes that has the team instead of a box */
const TEAM_PAGE = 0;

/**
 * Up to six Pokémon to fight with, of the team or of the Boxes, for whoever asks for them before a
 * battle. Whoever is fought goes inside, over the button. Those that cannot go are shown off and
 * say why when they are pressed; two that hold the same item have to be told apart before fighting.
 */
@Component({
  selector: 'app-team-picker',
  templateUrl: './team-picker.html',
  styleUrl: './team-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    MiniSpriteComponent,
    PgIconComponent,
    SpriteListDirective,
    SpritePlaceDirective,
    TranslatePipe,
  ],
  host: { class: 'block h-full' },
})
export class TeamPickerComponent {
  protected readonly captures = inject(CaptureStore);
  protected readonly names = inject(SpeciesNames);
  private readonly items = inject(HeldItemNames);
  private readonly language = inject(LanguageService);
  protected readonly phone = inject(PHONE_SCREEN);

  /** The level every one of them must reach; null when any level will do */
  readonly minLevel = input<number | null>(null);
  /** The level the ones above it fight at; null when each one fights at its own */
  readonly cap = input<number | null>(null);
  /** The copies chosen the last time, to start with those that can still go */
  readonly last = input<readonly number[]>([]);
  /** What is told over the button while nothing is wrong */
  readonly rule = input('');
  /** What the button says */
  readonly action = input<TranslationKey>('teamPicker.fight');
  /** What was chosen is on its way, so it cannot be chosen again */
  readonly pending = input(false);
  /** The copies chosen, in the order they fight */
  readonly fight = output<number[]>();

  protected readonly size = TEAM_SIZE;

  private readonly byId = computed(
    () => new Map(this.captures.copies().map((copy) => [copy.id, copy])),
  );
  /** There are copies to choose from, and they are of this moment */
  protected readonly ready = computed(
    () => !this.captures.copiesLoading() || this.captures.copies().length > 0,
  );
  /** It starts again only for another rival: the copies may come back while it is being chosen */
  private readonly start = computed(() => ({ ready: this.ready(), minLevel: this.minLevel() }), {
    equal: (a, b) => a.ready === b.ready && a.minLevel === b.minLevel,
  });
  private readonly ids = linkedSignal<number[]>(() => {
    const { minLevel } = this.start();
    return untracked(() => firstChoice(this.captures.copies(), this.last(), minLevel));
  });
  protected readonly chosen = computed(() =>
    this.ids().flatMap((id) => {
      const copy = this.byId().get(id);
      return copy && !refusalOf(copy, this.minLevel()) ? copy : [];
    }),
  );
  protected readonly free = computed(() =>
    Array.from({ length: TEAM_SIZE - this.chosen().length }, (_, index) => index),
  );
  private readonly picked = computed(() => new Set(this.chosen().map(({ id }) => id)));

  protected readonly page = signal(1);
  /** The team goes before the first box, so whoever leaves the choice can come back */
  protected readonly shown = computed(() =>
    this.captures
      .copies()
      .filter((copy) =>
        this.page() === TEAM_PAGE ? copy.teamSlot !== null : copy.box === this.page(),
      )
      .map((copy) => {
        const refusal = refusalOf(copy, this.minLevel());
        return {
          copy,
          refusal,
          chosen: this.picked().has(copy.id),
          label: refusal ? LABELS[refusal] : ('teamPicker.copy' as const),
        };
      }),
  );
  protected readonly pageName = computed(() =>
    this.page() === TEAM_PAGE
      ? this.language.translate('teamPicker.inTeam')
      : this.language.translate('teamPicker.box', { number: this.page() }),
  );

  /** Why the one just pressed cannot go; it stays until something else is pressed */
  private readonly refused = signal<{ copy: PokemonCopy; reason: Refusal | 'full' } | null>(null);
  protected readonly blocked = computed((): string | null => {
    const same = sameItem(this.chosen());
    if (same) {
      const [first, second] = same;
      return this.language.translate('teamPicker.itemRepeated', {
        first: this.nameOf(first),
        second: this.nameOf(second),
        item: this.items.item(first.heldItem!),
      });
    }
    return this.chosen().length ? null : this.language.translate('teamPicker.none');
  });
  protected readonly problem = computed((): string | null => {
    const refused = this.refused();
    if (!refused) {
      return this.blocked();
    }
    const { copy, reason } = refused;
    return this.language.translate(`teamPicker.${reason}`, {
      name: this.nameOf(copy),
      level: copy.level,
      needed: this.minLevel() ?? 1,
    });
  });

  constructor() {
    this.captures.loadCopies();
    effect(() => {
      // The names of the items are only needed to tell that two are the same
      if (sameItem(this.chosen())) {
        void loadHeldItems().catch(() => []);
      }
    });
  }

  protected capped(copy: PokemonCopy): boolean {
    const cap = this.cap();
    return cap !== null && copy.level > cap;
  }

  protected nameOf(copy: PokemonCopy): string {
    return copy.nickname || this.names.of(copy.pokemonId);
  }

  protected turn(step: number): void {
    const pages = this.captures.boxes() + 1;
    this.page.update((page) => (page + step + pages) % pages);
  }

  protected remove(copy: PokemonCopy): void {
    this.refused.set(null);
    this.ids.set(this.chosen().flatMap(({ id }) => (id === copy.id ? [] : id)));
  }

  protected toggle(copy: PokemonCopy, refusal: Refusal | null): void {
    if (this.picked().has(copy.id)) {
      this.remove(copy);
      return;
    }
    const reason = refusal ?? (this.chosen().length >= TEAM_SIZE ? 'full' : null);
    this.refused.set(reason ? { copy, reason } : null);
    if (!reason) {
      this.ids.set([...this.chosen().map(({ id }) => id), copy.id]);
    }
  }

  protected go(): void {
    if (!this.blocked()) {
      this.fight.emit(this.chosen().map(({ id }) => id));
    }
  }
}
