import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { PokemonType } from '../../models/pokemon-detail.model';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { typeColor, typeIconUrl } from './type-style';

/** Label of a Pokémon type: its icon and its name, on the colour of both */
@Component({
  selector: 'app-type-label',
  // The shadow keeps the white name legible on the lightest colours
  template: `<span
    class="flex h-6 items-center gap-0.5 overflow-hidden rounded-full pr-3 text-xs font-bold uppercase text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.8)] sm:h-7 sm:text-sm"
    [style.background-color]="color()"
  >
    <img
      [ngSrc]="icon()"
      alt=""
      width="60"
      height="60"
      loading="eager"
      class="h-6 w-6 sm:h-7 sm:w-7"
    />
    {{ key() | translate }}
  </span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgOptimizedImage, TranslatePipe],
  host: { class: 'flex' },
})
export class TypeLabelComponent {
  readonly type = input.required<PokemonType>();

  protected readonly icon = computed(() => typeIconUrl(this.type()));
  protected readonly color = computed(() => typeColor(this.type()));
  protected readonly key = computed((): TranslationKey => `types.${this.type()}`);
}
