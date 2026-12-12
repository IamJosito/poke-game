import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Rarity, RARITY_COLORS, rarityKey } from '../../Minigames/rarity';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** The name of a rarity on its colour */
@Component({
  selector: 'app-rarity-pill',
  template: `
    <span
      class="inline-block whitespace-nowrap rounded-full px-2.5 text-center text-xs font-bold leading-5 text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.6)]"
      [style.background-color]="color()"
      [attr.data-rarity]="rarity()"
      >{{ key() | translate }}</span
    >
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
})
export class RarityPillComponent {
  readonly rarity = input.required<Rarity>();
  protected readonly color = computed(() => RARITY_COLORS[this.rarity()]);
  protected readonly key = computed(() => rarityKey(this.rarity()));
}
