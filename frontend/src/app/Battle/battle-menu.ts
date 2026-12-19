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
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { BattleMenu } from './battle-director';
import { moveColors } from './battle-view';

const STRUGGLE = 'struggle';

/** The side menu of Brilliant Diamond with its two options, and the four moves */
@Component({
  selector: 'app-battle-menu',
  templateUrl: './battle-menu.html',
  styleUrl: './battle-menu.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { 'data-menu': '' },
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
  readonly phone = input(false);
  /** Only in Arcade, where a wild Pokémon can be left */
  readonly canFlee = input(false);
  /** What the end of the battle offers: another one, the next of the series, or the Arcade */
  readonly ending = input<'again' | 'next' | 'arcade'>('again');
  readonly fight = output<void>();
  readonly party = output<void>();
  readonly picked = output<string>();
  readonly back = output<void>();
  readonly flee = output<void>();
  readonly again = output<void>();
  readonly leave = output<void>();

  private readonly translations = inject(LanguageService);
  private readonly struggle = computed(() => this.translations.translate('battle.struggle'));

  protected readonly tiles = computed(() => {
    const moves = this.moves();
    const tiles = moves.map(({ id, pp, maxPp, disabled }) => {
      const move = this.catalog()?.moves[id];
      // With PP left, only Teleport is off, for lack of someone to change to
      const note = id === 'teleport' && disabled && pp > 0 ? ('battle.noSwitch' as const) : null;
      return this.tile(id, move?.[this.language()], move?.type ?? 'normal', note, {
        pp: String(pp),
        maxPp,
        off: disabled,
      });
    });
    if (moves.every(({ disabled }) => disabled)) {
      tiles.push(
        this.tile(STRUGGLE, this.struggle(), 'normal', 'battle.struggleNote', {
          pp: '—',
          maxPp: null,
          off: false,
        }),
      );
    }
    return tiles;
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
      ...moveColors(type),
      off: this.disabled() || off,
    };
  }
}
