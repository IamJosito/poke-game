import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MoveClass, PokedexCatalog } from '../catalog/pokedex-catalog';
import { Language, TranslationKey } from '../i18n/translations';
import { BattleMoveSlot } from '../models/battle.model';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { typeColor } from '../shared/TypeLabel/type-style';

export const STRUGGLE = 'struggle';

const CLASS_KEYS: Record<MoveClass, TranslationKey> = {
  physical: 'moveModal.classPhysical',
  special: 'moveModal.classSpecial',
  status: 'moveModal.classStatus',
};

/** What a move does: in the box of the message or, on a phone, over the moves */
@Component({
  selector: 'app-move-card',
  templateUrl: './move-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'pg-fic', '[class.pg-ficm]': 'phone()', 'data-move-card': '' },
})
export class MoveCardComponent {
  readonly move = input.required<string>();
  readonly moves = input.required<BattleMoveSlot[]>();
  readonly catalog = input.required<PokedexCatalog | null>();
  readonly language = input.required<Language>();
  readonly phone = input(false);

  protected readonly view = computed(() => {
    const id = this.move();
    const move = this.catalog()?.moves[id];
    const slot = this.moves().find((some) => some.id === id);
    const type = move?.type ?? 'normal';
    return {
      // No species learns it, so the catalog does not have it
      struggle: id === STRUGGLE,
      name: move?.[this.language()] ?? id.replaceAll('-', ' '),
      color: typeColor(type),
      typeKey: `types.${type}` as const,
      classKey: CLASS_KEYS[move?.cls ?? 'physical'],
      power: id === STRUGGLE ? 50 : (move?.power ?? '—'),
      accuracy: move?.accuracy ?? null,
      pp: slot ? `${slot.pp}/${slot.maxPp}` : '—',
      description: move?.desc[this.language()] ?? '',
    };
  });
}
