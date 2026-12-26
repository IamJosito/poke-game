import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { learnableMoves, PokedexCatalog } from '../catalog/pokedex-catalog';
import { TranslationKey } from '../i18n/translations';
import { StatValues } from '../models/capture.model';
import { MOVE_SLOTS, STAT_POINTS_MAX, TRAINING_STATS } from '../models/training.model';
import { LanguageService } from '../services/language.service';
import { MoveModalComponent } from '../shared/MoveModal/move-modal';
import { NatureModalComponent } from '../shared/NatureModal/nature-modal';
import { SelectMenuComponent } from '../shared/SelectMenu/select-menu';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';
import { typeColor } from '../shared/TypeLabel/type-style';
import { Draft, isNewMove, pointsLeft, setPoints } from './training-draft';

/** How a segment of a bar looks: kept, added now, taken off now, or empty */
type Segment = 'kept' | 'added' | 'removed' | 'empty';

const STAT_LABELS: Record<keyof StatValues, TranslationKey> = {
  hp: 'stats.hp',
  attack: 'stats.attack',
  defense: 'stats.defense',
  specialAttack: 'stats.special-attack',
  specialDefense: 'stats.special-defense',
  speed: 'stats.speed',
};

/**
 * The stat points, moves, nature and ability of a Pokémon, with the dialogs to choose them: the
 * training zone and the teams for the even battles. It marks what differs from [original] and
 * says what is chosen through [draft]; what that costs or where it is saved is up to the parent,
 * which also puts who it is over the stats (`editorHeader`) and, if there
 * is something else to choose, that after the ability (`editorFooter`).
 */
@Component({
  selector: 'app-pokemon-editor',
  templateUrl: './pokemon-editor.html',
  styleUrl: './pokemon-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    TypeLabelComponent,
    SelectMenuComponent,
    MoveModalComponent,
    NatureModalComponent,
  ],
  host: { class: 'contents' },
})
export class PokemonEditorComponent {
  private readonly language = inject(LanguageService);

  readonly catalog = input.required<PokedexCatalog | null>();
  readonly speciesId = input.required<number>();
  /** The moves its species learns by level are those up to this one; the rest ask for none */
  readonly learnLevel = input.required<number>();
  readonly stats = input.required<StatValues>();
  /** Whether [stats] are those it has now, whatever the draft says, or already those of the draft */
  readonly statsAreCurrent = input(true);
  /** What it had: the same as the draft when there is nothing to compare with */
  readonly original = input.required<Draft>();
  readonly draft = model.required<Draft>();

  protected readonly pointsMax = STAT_POINTS_MAX;
  private readonly segmentCount = Array.from({ length: STAT_POINTS_MAX }, (_, index) => index);
  protected readonly moveSlot = signal<number | null>(null);
  protected readonly choosingNature = signal(false);

  /** Each stat with its bar, the arrow of the nature chosen and whether it changed */
  protected readonly statRows = computed(() => {
    const original = this.original();
    const draft = this.draft();
    const values = this.stats();
    const left = pointsLeft(draft);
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
        value: values[key],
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
        canAdd: points < STAT_POINTS_MAX && left > 0,
      };
    });
  });

  protected readonly moves = computed(() => {
    const original = this.original();
    const draft = this.draft();
    const data = this.catalog();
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

  /** The moves the species can be taught at its level, and those it had */
  protected readonly learnable = computed(() => {
    const data = this.catalog();
    return data
      ? learnableMoves(
          data,
          this.speciesId(),
          this.learnLevel(),
          this.original().moves.filter((move) => move !== null),
        )
      : [];
  });
  protected readonly takenMoves = computed(() => {
    const slot = this.moveSlot();
    return this.draft().moves.filter(
      (move, index): move is string => move !== null && index !== slot,
    );
  });
  protected readonly emptyAllowed = computed(() => this.takenMoves().length > 0);
  protected readonly slotMove = computed(() => {
    const slot = this.moveSlot();
    return slot === null ? null : (this.draft().moves[slot] ?? null);
  });

  protected readonly nature = computed(() => {
    const id = this.draft().nature;
    const entry = this.catalog()?.natures[id];
    const stat = (key: keyof StatValues | null | undefined) =>
      key && entry?.up !== entry?.down ? STAT_LABELS[key] : null;
    return {
      name: entry?.[this.language.language()] ?? id,
      raised: stat(entry?.up),
      lowered: stat(entry?.down),
      isNew: id !== this.original().nature,
    };
  });

  protected readonly abilityOptions = computed(() => {
    const data = this.catalog();
    if (!data) {
      return [];
    }
    const lang = this.language.language();
    const ids = new Set([
      ...(data.speciesAbilities[this.speciesId()] ?? []),
      this.original().ability,
    ]);
    return [...ids].map((id) => ({ id, label: data.abilities[id]?.[lang] ?? id }));
  });
  /** The text of the game and, below, what the ability does in detail */
  protected readonly abilityTexts = computed(() => {
    const ability = this.catalog()?.abilities[this.draft().ability];
    const lang = this.language.language();
    return { description: ability?.desc[lang] ?? '', effect: ability?.effect[lang] ?? '' };
  });
  protected readonly abilityIsNew = computed(
    () => this.original().ability !== this.draft().ability,
  );

  protected add(stat: number, amount: number): void {
    this.setStat(stat, this.draft().points[stat] + amount);
  }

  protected setStat(stat: number, points: number): void {
    this.draft.update((draft) => setPoints(draft, stat, points));
  }

  protected pickMove(move: string | null): void {
    const slot = this.moveSlot();
    this.moveSlot.set(null);
    this.draft.update((draft) => ({
      ...draft,
      moves: draft.moves.map((own, index) => (index === slot ? move : own)),
    }));
  }

  protected pickNature(nature: string): void {
    this.choosingNature.set(false);
    this.draft.update((draft) => ({ ...draft, nature }));
  }

  protected pickAbility(ability: string): void {
    this.draft.update((draft) => ({ ...draft, ability }));
  }
}
