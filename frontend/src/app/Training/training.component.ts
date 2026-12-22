import { NgOptimizedImage } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { loadCatalog, movesUpTo, PokedexCatalog } from '../catalog/pokedex-catalog';
import { TranslationKey } from '../i18n/translations';
import { PokemonCopy } from '../models/capture.model';
import {
  MOVE_SLOTS,
  STAT_POINTS_MAX,
  TOTAL_POINTS_MAX,
  TRAINING_STATS,
  TrainingPrices,
} from '../models/training.model';
import { LanguageService } from '../services/language.service';
import { TrainingService } from '../services/training.service';
import { CanLeave } from '../shared/can-leave.guard';
import { ConfirmDialogComponent } from '../shared/ConfirmDialog/confirm-dialog';
import { MoveModalComponent } from '../shared/MoveModal/move-modal';
import { NatureModalComponent } from '../shared/NatureModal/nature-modal';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { SelectMenuComponent } from '../shared/SelectMenu/select-menu';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';
import { typeColor } from '../shared/TypeLabel/type-style';
import { SoundService } from '../sound/sound.service';
import { AuthStore } from '../store/auth.store';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';
import { PriceStore } from '../store/price.store';
import { WalletStore } from '../store/wallet.store';
import { menuIconUrl, shinySpriteUrl, spriteUrl } from '../transformer/pokemon.transformer';
import { BoxPickerComponent } from './box-picker';
import {
  costOf,
  Draft,
  draftOf,
  isChanged,
  isNewMove,
  isValid,
  pointsLeft,
  setPoints,
} from './training-draft';
import { AmountPipe } from '../shared/AmountPipe/amount.pipe';

/** Places of the team */
const TEAM_SIZE = 6;

/** The API answers these codes when it refuses a training */
const ERROR_KEYS: Record<string, TranslationKey> = {
  INVALID_TRAINING: 'training.errorInvalid',
  INVALID_MOVE: 'training.errorMove',
  INVALID_ABILITY: 'training.errorAbility',
  NOT_ENOUGH_MONEY: 'training.errorMoney',
  COPY_RESERVED: 'errors.reserved',
};

/** How a segment of a bar looks: kept, added now, taken off now, or empty */
type Segment = 'kept' | 'added' | 'removed' | 'empty';

const STAT_LABELS: Record<(typeof TRAINING_STATS)[number], TranslationKey> = {
  hp: 'stats.hp',
  attack: 'stats.attack',
  defense: 'stats.defense',
  specialAttack: 'stats.special-attack',
  specialDefense: 'stats.special-defense',
  speed: 'stats.speed',
};

/**
 * The training zone: a Pokémon of the team or of the Boxes gets its stat points, moves, nature and
 * ability changed, paid in pokédollars. Nothing is sent until "Train", and leaving with changes
 * that are not saved asks first.
 */
@Component({
  selector: 'app-training',
  templateUrl: './training.component.html',
  styleUrl: './training.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ScreenComponent,
    TranslatePipe,
    AmountPipe,
    NgOptimizedImage,
    TypeLabelComponent,
    PgIconComponent,
    SelectMenuComponent,
    ConfirmDialogComponent,
    MoveModalComponent,
    NatureModalComponent,
    BoxPickerComponent,
  ],
})
export class TrainingComponent implements CanLeave {
  protected readonly authStore = inject(AuthStore);
  private readonly captureStore = inject(CaptureStore);
  private readonly pokemonStore = inject(PokemonStore);
  private readonly walletStore = inject(WalletStore);
  private readonly priceStore = inject(PriceStore);
  private readonly service = inject(TrainingService);
  private readonly language = inject(LanguageService);
  private readonly toasts = inject(ToastService);
  private readonly sound = inject(SoundService);

  protected readonly pointsMax = STAT_POINTS_MAX;
  protected readonly totalMax = TOTAL_POINTS_MAX;
  protected readonly segmentCount = Array.from({ length: STAT_POINTS_MAX }, (_, index) => index);
  protected readonly menuIconUrl = menuIconUrl;

  protected readonly catalog = signal<PokedexCatalog | null>(null);
  /** Who the data of a Pokémon sent here to be trained, if any */
  private readonly selectedId = signal<number | null>(
    Number(inject(ActivatedRoute).snapshot.queryParamMap.get('copy')) || null,
  );
  protected readonly choosingFromBox = signal(false);
  protected readonly moveSlot = signal<number | null>(null);
  protected readonly choosingNature = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<TranslationKey | null>(null);
  /** Waiting for the answer of the warning about losing changes */
  protected readonly discarding = signal<((leave: boolean) => void) | null>(null);

  private readonly pokemonById = computed(
    () => new Map(this.pokemonStore.pokemons().map((pokemon) => [pokemon.id, pokemon])),
  );

  protected readonly team = computed(() =>
    this.captureStore
      .copies()
      .filter((copy) => copy.teamSlot !== null)
      .map((copy) => this.entry(copy)),
  );

  protected readonly selected = computed(
    () =>
      this.captureStore
        .copies()
        // One reserved for a friend is not trained
        .find(({ id, reserved }) => id === this.selectedId() && !reserved) ?? null,
  );
  protected readonly current = computed(() => {
    const copy = this.selected();
    return copy ? this.entry(copy) : null;
  });

  /** The six places of the team, the empty ones as null; a copy chosen from a Box takes none */
  protected readonly slots = computed(() =>
    Array.from({ length: TEAM_SIZE }, (_, index) => this.team()[index] ?? null),
  );
  protected readonly teamSize = TEAM_SIZE;

  private readonly original = computed(
    () => {
      const copy = this.selected();
      return { id: copy?.id ?? null, draft: copy ? draftOf(copy) : null };
    },
    // A reload of the copies must not undo what is being written
    {
      equal: (a, b) =>
        a.id === b.id && (a.draft && b.draft ? !isChanged(a.draft, b.draft) : a.draft === b.draft),
    },
  );
  protected readonly draft = linkedSignal<{ id: number | null; draft: Draft | null }, Draft | null>(
    {
      source: this.original,
      computation: ({ draft }) => draft,
    },
  );

  protected readonly dirty = computed(() => {
    const { draft: original } = this.original();
    const draft = this.draft();
    return !!original && !!draft && isChanged(original, draft);
  });

  protected readonly left = computed(() => {
    const draft = this.draft();
    return draft ? pointsLeft(draft) : TOTAL_POINTS_MAX;
  });

  private readonly prices = computed((): TrainingPrices => ({
    point: this.priceStore.trainingPrice('point'),
    move: this.priceStore.trainingPrice('move'),
    nature: this.priceStore.trainingPrice('nature'),
    ability: this.priceStore.trainingPrice('ability'),
  }));
  protected readonly cost = computed(() => {
    const { draft: original } = this.original();
    const draft = this.draft();
    return original && draft
      ? costOf(original, draft, this.prices())
      : { points: 0, moves: 0, nature: 0, ability: 0, total: 0 };
  });
  /** How many pokédollars the player is short of, 0 when the money is enough */
  protected readonly missing = computed(() =>
    Math.max(0, this.cost().total - this.walletStore.wallet().pokedollars),
  );
  protected readonly walletPokedollars = computed(() => this.walletStore.wallet().pokedollars);
  protected readonly canTrain = computed(() => {
    const draft = this.draft();
    return (
      this.authStore.isLoggedIn() &&
      !this.saving() &&
      this.dirty() &&
      !!draft &&
      isValid(draft) &&
      this.missing() === 0
    );
  });

  /** Each stat with its bar, the arrow of the nature chosen and whether it changed */
  protected readonly stats = computed(() => {
    const { draft: original } = this.original();
    const draft = this.draft();
    const copy = this.selected();
    if (!original || !draft || !copy) {
      return [];
    }
    const nature = this.catalog()?.natures[draft.nature];
    const raised = nature?.up !== nature?.down ? nature?.up : null;
    const lowered = nature?.up !== nature?.down ? nature?.down : null;
    return TRAINING_STATS.map((key, index) => {
      const points = draft.points[index];
      const before = original.points[index];
      return {
        key,
        index,
        label: STAT_LABELS[key],
        value: copy.stats[key],
        points,
        changed: points !== before,
        effect: key === raised ? 'up' : key === lowered ? 'down' : null,
        segments: this.segmentCount.map((segment): Segment => {
          if (segment < Math.min(points, before)) {
            return 'kept';
          }
          if (segment < points) {
            return 'added';
          }
          return segment < before ? 'removed' : 'empty';
        }),
        canRemove: points > 0,
        canAdd: points < STAT_POINTS_MAX && this.left() > 0,
      };
    });
  });

  protected readonly moves = computed(() => {
    const { draft: original } = this.original();
    const draft = this.draft();
    const data = this.catalog();
    if (!original || !draft) {
      return [];
    }
    return Array.from({ length: MOVE_SLOTS }, (_, slot) => {
      const id = draft.moves[slot];
      const move = id ? data?.moves[id] : undefined;
      return {
        slot,
        id,
        name: id ? (move?.[this.language.language()] ?? id.replaceAll('-', ' ')) : null,
        type: move?.type ?? null,
        color: move?.type ? typeColor(move.type) : null,
        pp: move?.pp ?? null,
        isNew: isNewMove(original, id),
      };
    });
  });

  /** The moves the species learns by level up to the level of the copy, and those it has now */
  protected readonly learnable = computed(() => {
    const copy = this.selected();
    const data = this.catalog();
    const { draft: original } = this.original();
    if (!copy || !data || !original) {
      return [];
    }
    return movesUpTo(
      data,
      copy.pokemonId,
      copy.level,
      original.moves.filter((move) => move !== null),
    );
  });
  protected readonly takenMoves = computed(() => {
    const slot = this.moveSlot();
    const draft = this.draft();
    return (draft?.moves ?? []).filter(
      (move, index): move is string => move !== null && index !== slot,
    );
  });
  protected readonly emptyAllowed = computed(() => this.takenMoves().length > 0);
  protected readonly slotMove = computed(() => {
    const slot = this.moveSlot();
    return slot === null ? null : (this.draft()?.moves[slot] ?? null);
  });

  protected readonly nature = computed(() => {
    const { draft: original } = this.original();
    const draft = this.draft();
    const data = this.catalog();
    if (!draft || !original) {
      return null;
    }
    const entry = data?.natures[draft.nature];
    const lang = this.language.language();
    const stat = (key: keyof typeof STAT_LABELS | null | undefined) =>
      key && entry?.up !== entry?.down ? STAT_LABELS[key] : null;
    return {
      name: entry?.[lang] ?? draft.nature,
      raised: stat(entry?.up),
      lowered: stat(entry?.down),
      isNew: draft.nature !== original.nature,
    };
  });

  protected readonly abilities = computed(() => {
    const copy = this.selected();
    const data = this.catalog();
    const { draft: original } = this.original();
    if (!copy || !data || !original) {
      return [];
    }
    const lang = this.language.language();
    const ids = new Set([...(data.speciesAbilities[copy.pokemonId] ?? []), original.ability]);
    return [...ids].map((id) => ({ id, name: data.abilities[id]?.[lang] ?? id }));
  });
  protected readonly abilityOptions = computed(() =>
    this.abilities().map(({ id, name }) => ({ id, label: name })),
  );
  /** The text of the game and, below, what the ability does in detail */
  protected readonly abilityTexts = computed(() => {
    const ability = this.catalog()?.abilities[this.draft()?.ability ?? ''];
    const lang = this.language.language();
    return { description: ability?.desc[lang] ?? '', effect: ability?.effect[lang] ?? '' };
  });
  protected readonly abilityIsNew = computed(() => {
    const { draft: original } = this.original();
    const draft = this.draft();
    return !!original && !!draft && original.ability !== draft.ability;
  });

  constructor() {
    this.captureStore.loadCopies();
    this.priceStore.refresh();
    void loadCatalog().then((loaded) => this.catalog.set(loaded));
  }

  private entry(copy: PokemonCopy) {
    const pokemon = this.pokemonById().get(copy.pokemonId);
    return {
      copy,
      name: copy.nickname ?? pokemon?.displayName ?? '',
      sprite: copy.shiny ? shinySpriteUrl(copy.pokemonId) : spriteUrl(copy.pokemonId),
    };
  }

  /** Called by the guard of the route: asks first when there is something to lose */
  canLeave(): boolean | Promise<boolean> {
    return !this.dirty() || this.ask();
  }

  private ask(): Promise<boolean> {
    return new Promise((resolve) => this.discarding.set(resolve));
  }

  protected answer(leave: boolean): void {
    const resolve = this.discarding();
    this.discarding.set(null);
    resolve?.(leave);
  }

  protected async choose(copy: PokemonCopy): Promise<void> {
    this.choosingFromBox.set(false);
    if (copy.id === this.selectedId() || (this.dirty() && !(await this.ask()))) {
      return;
    }
    this.sound.play('select');
    this.error.set(null);
    this.selectedId.set(copy.id);
  }

  protected openBox(): void {
    this.sound.play('open');
    this.choosingFromBox.set(true);
  }

  protected add(stat: number, amount: number): void {
    this.update((draft) => setPoints(draft, stat, draft.points[stat] + amount));
  }

  protected setStat(stat: number, points: number): void {
    this.update((draft) => setPoints(draft, stat, points));
  }

  protected pickMove(move: string | null): void {
    const slot = this.moveSlot();
    this.moveSlot.set(null);
    if (slot === null) {
      return;
    }
    this.update((draft) => ({
      ...draft,
      moves: draft.moves.map((own, index) => (index === slot ? move : own)),
    }));
  }

  protected pickNature(nature: string): void {
    this.choosingNature.set(false);
    this.update((draft) => ({ ...draft, nature }));
  }

  protected pickAbility(ability: string): void {
    this.update((draft) => ({ ...draft, ability }));
  }

  protected reset(): void {
    this.sound.play('back');
    this.error.set(null);
    this.draft.set(this.original().draft);
  }

  private update(change: (draft: Draft) => Draft): void {
    const draft = this.draft();
    if (draft) {
      this.error.set(null);
      this.draft.set(change(draft));
    }
  }

  protected async train(): Promise<void> {
    const copy = this.selected();
    const draft = this.draft();
    if (!copy || !draft || !this.canTrain()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      const { copy: trained, balance } = await firstValueFrom(this.service.train(copy.id, draft));
      this.captureStore.receiveTrained(trained);
      this.walletStore.receive({ wallet: balance });
      this.sound.play('train');
      this.toasts.success(
        this.language.translate('training.done', { name: this.current()?.name ?? '' }),
      );
    } catch (failure) {
      const code = failure instanceof HttpErrorResponse ? failure.error?.code : null;
      this.error.set(ERROR_KEYS[code] ?? 'training.errorFailed');
    } finally {
      this.saving.set(false);
    }
  }
}
