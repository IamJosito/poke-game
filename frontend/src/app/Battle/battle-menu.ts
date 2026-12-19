import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';
import { PokedexCatalog } from '../catalog/pokedex-catalog';
import { Language } from '../i18n/translations';
import { BattleMoveSlot } from '../models/battle.model';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { BattleMenu } from './battle-director';
import { moveColors } from './battle-view';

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

  protected readonly tiles = computed(() => {
    const moves = this.moves();
    // Without PP in any move the server makes it struggle, whichever is picked
    const struggles = moves.every(({ pp }) => pp <= 0);
    return moves.map(({ id, pp, maxPp }) => {
      const move = this.catalog()?.moves[id];
      const type = move?.type ?? 'normal';
      return {
        id,
        name: (move?.[this.language()] ?? id.replaceAll('-', ' ')).toLocaleUpperCase(),
        type,
        typeKey: `types.${type}` as const,
        pp,
        maxPp,
        ...moveColors(type),
        off: this.disabled() || (pp <= 0 && !struggles),
      };
    });
  });
}
