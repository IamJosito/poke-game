import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { TranslationKey } from '../../i18n/translations';
import { UsedCandy } from '../../models/candy.model';
import { PokemonCopy, StatValues } from '../../models/capture.model';
import { LanguageService } from '../../services/language.service';
import { SoundService } from '../../sound/sound.service';
import { SpeciesNames } from '../../shared/Friends/Trades/trade-names';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { CandyStore } from '../../store/candy.store';
import { CaptureStore } from '../../store/capture.store';
import { shinySpriteUrl, spriteUrl } from '../../transformer/pokemon.transformer';
import { candyBlock, evolutionsAt, MAX_LEVEL } from './candy-view';

type Place = 'team' | 'box';

const STATS: readonly (keyof StatValues)[] = [
  'hp',
  'attack',
  'defense',
  'specialAttack',
  'specialDefense',
  'speed',
];

/** What came of using the candies, with the Pokémon as it was used and the part of it on screen */
type Result = { used: UsedCandy; nickname: string | null; shiny: boolean; step: number };

/**
 * «Use Rare Candy»: which Pokémon, of the team or of a Box, and how many; and then the levels it
 * went up with its new stats, or what it evolved into, one evolution after the other.
 */
@Component({
  selector: 'app-candy-dialog',
  templateUrl: './candy-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, PgIconComponent, TranslatePipe],
})
export class CandyDialogComponent {
  protected readonly store = inject(CandyStore);
  private readonly captures = inject(CaptureStore);
  private readonly species = inject(SpeciesNames);
  private readonly language = inject(LanguageService);
  private readonly sound = inject(SoundService);

  readonly closed = output<void>();

  protected readonly places: readonly { id: Place; key: TranslationKey }[] = [
    { id: 'team', key: 'candy.team' },
    { id: 'box', key: 'candy.box' },
  ];
  protected readonly stats = STATS;
  protected readonly result = signal<Result | null>(null);
  protected readonly error = signal<TranslationKey | null>(null);

  private readonly picked = signal<Place | null>(null);
  /** The team unless another one is picked; without a team, the Boxes are what there is */
  protected readonly place = computed((): Place => {
    const copies = this.captures.copies();
    const empty = copies.length > 0 && copies.every(({ teamSlot }) => teamSlot === null);
    return this.picked() ?? (empty ? 'box' : 'team');
  });
  protected readonly box = signal(1);
  protected readonly boxCount = computed(() => this.captures.boxes());

  private readonly battling = computed(() => new Set(this.store.candies()?.battling ?? []));

  protected readonly slots = computed(() => {
    const inTeam = this.place() === 'team';
    const box = this.box();
    const battling = this.battling();
    return this.captures
      .copies()
      .filter((copy) =>
        inTeam ? copy.teamSlot !== null : copy.teamSlot === null && copy.box === box,
      )
      .sort((a, b) => (a.teamSlot ?? a.slot ?? 0) - (b.teamSlot ?? b.slot ?? 0))
      .map((copy) => {
        const block = candyBlock(copy, battling);
        return {
          copy,
          name: this.nameOf(copy),
          sprite: this.spriteOf(copy.pokemonId, !!copy.shiny),
          reason: block && (`candy.${block}` as const),
        };
      });
  });

  /** The one chosen stays while it can take candies; at first, the first one of the place that can */
  private readonly chosenId = signal<number | null>(null);
  protected readonly chosen = computed(() => {
    const battling = this.battling();
    const free = (copy: PokemonCopy) => !candyBlock(copy, battling);
    const picked = this.captures.copies().find(({ id }) => id === this.chosenId());
    if (picked && free(picked)) {
      return picked;
    }
    return this.slots().find(({ reason }) => !reason)?.copy ?? null;
  });

  protected readonly most = computed(() => {
    const copy = this.chosen();
    return copy ? Math.min(this.store.quantity(), MAX_LEVEL - copy.level) : 0;
  });

  /** One again with each Pokémon, and never more than it can take */
  private readonly wanted = linkedSignal<number | undefined, number>({
    source: () => this.chosen()?.id,
    computation: () => 1,
  });
  protected readonly quantity = computed(() => Math.max(1, Math.min(this.wanted(), this.most())));

  protected readonly preview = computed(() => {
    const copy = this.chosen();
    if (!copy) {
      return null;
    }
    const level = copy.level + this.quantity();
    const into = evolutionsAt(this.store.candies()?.evolutions ?? [], copy.id, level);
    return {
      name: this.nameOf(copy),
      sprite: this.spriteOf(copy.pokemonId, !!copy.shiny),
      from: copy.level,
      level,
      evolves: into.length > 0,
      /** Which of several it will be is luck */
      into: into.length === 1 ? this.species.of(into[0]) : null,
    };
  });

  protected readonly outcome = computed(() => {
    const result = this.result();
    if (!result) {
      return null;
    }
    const { used, shiny, nickname } = result;
    const step = used.steps[result.step];
    return {
      name: nickname ?? this.species.of(step.from),
      into: step.into === null ? null : this.species.of(step.into),
      sprite: this.spriteOf(step.into ?? step.from, shiny),
      from: step.fromLevel,
      level: step.level,
      rows: STATS.map((key) => ({
        key: `battleStatShort.${key}` as const,
        before: step.before[key],
        after: step.after[key],
        up: step.after[key] - step.before[key],
      })),
      shedName: step.shed === null ? null : this.species.of(step.shed),
      /** There is another evolution, or more levels, still to be shown */
      more: result.step < used.steps.length - 1,
    };
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    this.captures.loadCopies();
    this.store.show();
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected show(place: Place): void {
    this.picked.set(place);
    this.chosenId.set(null);
    this.error.set(null);
  }

  protected turnBox(by: number): void {
    const count = this.boxCount();
    this.box.set(((this.box() - 1 + by + count) % count) + 1);
    this.chosenId.set(null);
    this.error.set(null);
  }

  protected choose(copy: PokemonCopy): void {
    this.chosenId.set(copy.id);
    this.error.set(null);
  }

  protected count(quantity: number): void {
    this.wanted.set(Math.max(1, Math.min(quantity, this.most())));
  }

  protected async use(): Promise<void> {
    const copy = this.chosen();
    if (!copy || this.store.using() || this.most() < 1) {
      return;
    }
    this.error.set(null);
    const quantity = this.quantity();
    const outcome = await this.store.use(copy.id, quantity);
    if ('error' in outcome) {
      this.error.set(outcome.error);
      return;
    }
    this.sound.play('levelup');
    this.chosenId.set(copy.id);
    this.wanted.set(1);
    const { used } = outcome;
    this.result.set({ used, nickname: copy.nickname, shiny: !!copy.shiny, step: 0 });
  }

  /** The next part of what the candies did, or the end of the dialog */
  protected next(): void {
    const result = this.result();
    if (result && result.step < result.used.steps.length - 1) {
      this.sound.play('levelup');
      this.result.set({ ...result, step: result.step + 1 });
    } else {
      this.closed.emit();
    }
  }

  protected another(): void {
    this.result.set(null);
  }

  /** Escape */
  protected cancel(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }

  private nameOf({ nickname, pokemonId }: PokemonCopy): string {
    this.language.language();
    return nickname ?? this.species.of(pokemonId);
  }

  private spriteOf(pokemonId: number, shiny: boolean): string {
    return shiny ? shinySpriteUrl(pokemonId) : spriteUrl(pokemonId);
  }
}
