import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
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

const STRUGGLE = 'struggle';

/**
 * The actions of the battle, in the 2 × 2 block under the scene: «Fight» and «Pokémon», or the
 * moves. The block never changes size: while a turn is played its buttons stay, dimmed
 */
@Component({
  selector: 'app-battle-menu',
  templateUrl: './battle-menu.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, PgIconComponent],
  host: { class: 'pg-act', 'data-menu': '' },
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
  readonly fight = output<void>();
  readonly party = output<void>();
  readonly picked = output<string>();
  readonly flee = output<void>();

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
    return moves.map(({ id, pp, maxPp, disabled }) => {
      const move = this.catalog()?.moves[id];
      // With PP left, only Teleport is off, for lack of someone to change to
      const note = id === 'teleport' && disabled && pp > 0 ? ('battle.noSwitch' as const) : null;
      return this.tile(id, move?.[this.language()], move?.type ?? 'normal', note, {
        pp: String(pp),
        maxPp,
        off: disabled,
      });
    });
  });

  private tile(
    id: string,
    name: string | undefined,
    type: PokemonType,
    note: 'battle.noSwitch' | 'battle.struggleNote' | null,
    { pp, maxPp, off }: { pp: string; maxPp: number | null; off: boolean },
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
    };
  }
}
