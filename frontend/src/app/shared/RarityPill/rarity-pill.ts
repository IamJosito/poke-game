import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Rarity, RARITY_COLORS, rarityKey } from '../../Minigames/rarity';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** The name of a rarity on its colour */
@Component({
  selector: 'app-rarity-pill',
  template: `
    <span
      class="pg-tag text-white"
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
