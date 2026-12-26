import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { PokemonType } from '../../models/pokemon-detail.model';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { typeColor } from './type-style';

/** Label of a Pokémon type: its name on its colour, or only its first three letters if [short] */
@Component({
  selector: 'app-type-label',
  template: `<span
    class="pg-type"
    [class]="short() ? '!px-[5px] !text-[11px]' : ''"
    [attr.role]="short() ? 'img' : null"
    [attr.title]="short() ? (key() | translate) : null"
    [attr.aria-label]="short() ? (key() | translate) : null"
    [style.background-color]="color()"
    >{{ short() ? (key() | translate).slice(0, 3).toUpperCase() : (key() | translate) }}</span
  >`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'flex' },
})
export class TypeLabelComponent {
  readonly type = input.required<PokemonType>();
  /** For where the whole name does not fit */
  readonly short = input(false);

  protected readonly color = computed(() => typeColor(this.type()));
  protected readonly key = computed((): TranslationKey => `types.${this.type()}`);
}
