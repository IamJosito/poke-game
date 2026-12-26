import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  model,
  output,
  ViewEncapsulation,
} from '@angular/core';
import { PokedexCatalog } from '../catalog/pokedex-catalog';
import { Language } from '../i18n/translations';
import { BattleMoveSlot } from '../models/battle.model';
import { PokemonType } from '../models/pokemon-detail.model';
import { LanguageService } from '../services/language.service';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { typeColor } from '../shared/TypeLabel/type-style';
import { BattleMenu } from './battle-director';
import { BALL_URL } from './battle-view';
import { MoveCardComponent, STRUGGLE } from './move-card';

/** From here on a press only shows the card of the move */
const HOLD_MS = 350;
/** How late the click of a press that has just ended may come */
const LATE_CLICK_MS = 400;

/**
 * The actions of the battle, in the 2 × 2 block under the scene: «Fight», «Pokémon» and «Stats», or the
 * moves. The block never changes size: while a turn is played its buttons stay, dimmed
 */
@Component({
  selector: 'app-battle-menu',
  templateUrl: './battle-menu.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent, MoveCardComponent],
  host: { class: 'pg-act', 'data-menu': '', '[class.bt-wild]': '!!balls()' },
})
export class BattleMenuComponent {
  readonly menu = input.required<BattleMenu>();
  readonly moves = input.required<BattleMoveSlot[]>();
  readonly catalog = input.required<PokedexCatalog | null>();
  readonly language = input.required<Language>();
  readonly disabled = input(false);
  /** The player's Pokémon, for the note of Struggle */
  readonly name = input('');
  /** It cannot be changed */
  readonly trapped = input(false);
  /** Only in Arcade, where a wild Pokémon can be left */
  readonly canFlee = input(false);
  /**
   * Only against a wild Pokémon that can be caught: how many balls there are, null until it is known, and
   * whether it is out of sight, so none can be thrown. Its way out is in the header
   */
  readonly balls = input<{ count: number | null; hidden: boolean } | null>(null);
  readonly phone = input(false);
  /** The move whose card is shown: the one pointed at, focused with the keyboard or held down */
  readonly viewed = model<string | null>(null);
  readonly fight = output<void>();
  readonly party = output<void>();
  readonly stats = output<void>();
  readonly picked = output<string>();
  readonly flee = output<void>();
  readonly throwBall = output<void>();

  protected readonly ball = BALL_URL;

  private readonly translations = inject(LanguageService);
  private readonly struggle = computed(() => this.translations.translate('battle.struggle'));

  /** The main buttons wait while a turn is played or when it is not the turn of the player */
  protected readonly locked = computed(() => this.disabled() || this.menu() !== 'main');

  protected readonly tiles = computed(() => {
    const moves = this.moves();
    if (moves.every(({ disabled }) => disabled)) {
      // With no PP left there is only Struggle
      return [
        this.tile(STRUGGLE, this.struggle(), 'normal', 'battle.struggleNote', {
          pp: '—',
          maxPp: null,
          off: false,
        }),
      ];
    }
    return moves.map(({ id, pp, maxPp, disabled, block }) => {
      const move = this.catalog()?.moves[id];
      // With PP left, only Teleport is off, for lack of someone to change to
      const note =
        id === 'teleport' && disabled && pp > 0 && !block ? ('battle.noSwitch' as const) : null;
      return this.tile(id, move?.[this.language()], move?.type ?? 'normal', note, {
        pp: String(pp),
        maxPp,
        off: disabled,
        blockKey: block
          ? block.reason === 'DISABLED'
            ? 'battle.moveDisabled'
            : 'battle.moveBlocked'
          : null,
      });
    });
  });

  private holding?: ReturnType<typeof setTimeout>;
  private forgetting?: ReturnType<typeof setTimeout>;
  private pressedAt = 0;
  /** The press has shown the card, so the click it ends with does not use the move */
  private held = false;

  constructor() {
    // Nothing stays over what comes next
    effect(() => {
      if (this.menu() !== 'moves' || this.disabled()) {
        this.unview();
      }
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.holding);
      clearTimeout(this.forgetting);
    });
  }

  protected pick(move: string, off: boolean): void {
    const held = this.held;
    this.held = false;
    if (held || off) {
      return;
    }
    this.unview();
    this.picked.emit(move);
  }

  /** Moving over it, as the moves may have come up under a mouse that was still */
  protected point(event: PointerEvent, move: string): void {
    if (event.pointerType === 'mouse') {
      this.viewed.set(move);
    }
  }

  protected press(event: PointerEvent, move: string): void {
    this.held = false;
    clearTimeout(this.forgetting);
    if (event.pointerType === 'mouse') {
      return;
    }
    this.pressedAt = event.timeStamp;
    clearTimeout(this.holding);
    this.holding = setTimeout(() => {
      this.held = true;
      this.viewed.set(move);
    }, HOLD_MS);
  }

  protected release(event: PointerEvent): void {
    if (event.pointerType === 'mouse') {
      return;
    }
    // The timer may be late when the page is busy
    this.held ||= event.timeStamp - this.pressedAt >= HOLD_MS;
    this.unview();
    this.forgetting = setTimeout(() => (this.held = false), LATE_CLICK_MS);
  }

  protected focused(event: FocusEvent, move: string): void {
    if ((event.target as HTMLElement).matches(':focus-visible')) {
      this.viewed.set(move);
    }
  }

  protected unview(): void {
    clearTimeout(this.holding);
    this.viewed.set(null);
  }

  private tile(
    id: string,
    name: string | undefined,
    type: PokemonType,
    note: 'battle.noSwitch' | 'battle.struggleNote' | null,
    {
      pp,
      maxPp,
      off,
      blockKey = null,
    }: {
      pp: string;
      maxPp: number | null;
      off: boolean;
      blockKey?: 'battle.moveDisabled' | 'battle.moveBlocked' | null;
    },
  ) {
    return {
      id,
      name: (name ?? id.replaceAll('-', ' ')).toLocaleUpperCase(),
      type,
      typeKey: `types.${type}` as const,
      note,
      pp,
      maxPp,
      labelKey: maxPp === null ? ('battle.moveLabelNoMax' as const) : ('battle.moveLabel' as const),
      count: maxPp === null ? pp : `${pp}/${maxPp}`,
      color: typeColor(type),
      off: this.disabled() || off,
      blockKey,
    };
  }
}
