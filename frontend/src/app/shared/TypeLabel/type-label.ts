import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { PokemonType } from '../../models/pokemon-detail.model';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { typeColor } from './type-style';

/** Label of a Pokémon type: its name on its colour */
@Component({
  selector: 'app-type-label',
  template: `<span class="pg-type" [style.background-color]="color()">{{
    key() | translate
  }}</span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'flex' },
})
export class TypeLabelComponent {
  readonly type = input.required<PokemonType>();

  protected readonly color = computed(() => typeColor(this.type()));
  protected readonly key = computed((): TranslationKey => `types.${this.type()}`);
}
