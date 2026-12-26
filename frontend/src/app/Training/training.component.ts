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
import { catalogOf } from '../catalog/pokedex-catalog';
import { TranslationKey } from '../i18n/translations';
import { PokemonCopy } from '../models/capture.model';
import { TOTAL_POINTS_MAX, TrainingPrices } from '../models/training.model';
import { LanguageService } from '../services/language.service';
import { TrainingService } from '../services/training.service';
import { CanLeave } from '../shared/can-leave.guard';
import { ConfirmDialogComponent } from '../shared/ConfirmDialog/confirm-dialog';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ToastService } from '../shared/Toast/toast.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { SoundService } from '../sound/sound.service';
import { AuthStore } from '../store/auth.store';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';
import { PriceStore } from '../store/price.store';
import { WalletStore } from '../store/wallet.store';
import { shinySpriteUrl, spriteUrl } from '../transformer/pokemon.transformer';
import { BoxPickerComponent } from './box-picker';
import { PokemonEditorComponent } from './pokemon-editor';
import { costOf, Draft, draftOf, isChanged, isValid, pointsLeft } from './training-draft';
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

/**
 * The training zone: a Pokémon of the team or of the Boxes gets its stat points, moves, nature and
 * ability changed, paid in pokédollars. Nothing is sent until "Train", and leaving with changes
 * that are not saved asks first.
 */
@Component({
  selector: 'app-training',
  templateUrl: './training.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ScreenComponent,
    TranslatePipe,
    AmountPipe,
    NgOptimizedImage,
    PgIconComponent,
    ConfirmDialogComponent,
    BoxPickerComponent,
    PokemonEditorComponent,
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

  protected readonly totalMax = TOTAL_POINTS_MAX;

  /** Who the data of a Pokémon sent here to be trained, if any */
  private readonly selectedId = signal<number | null>(
    Number(inject(ActivatedRoute).snapshot.queryParamMap.get('copy')) || null,
  );
  protected readonly choosingFromBox = signal(false);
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
  /** With what the one selected can have and learn, once it arrives */
  protected readonly catalog = catalogOf(() => {
    const copy = this.selected();
    return copy ? [copy.pokemonId] : [];
  });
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

  /** What the Pokémon has now, to mark and to charge what changes */
  protected readonly initial = computed(() => this.original().draft);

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

  constructor() {
    this.captureStore.loadCopies();
    this.priceStore.refresh();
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

  protected reset(): void {
    this.sound.play('back');
    this.error.set(null);
    this.draft.set(this.original().draft);
  }

  /** What the editor says is chosen now */
  protected change(draft: Draft): void {
    this.error.set(null);
    this.draft.set(draft);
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
