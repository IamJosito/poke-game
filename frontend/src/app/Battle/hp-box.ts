import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { BattleMember } from '../models/battle.model';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { genderSign, hpColor, STATUS_STYLES } from './battle-view';

/** The box of HP as HeartGold draws it; the player's also has the numbers and the experience */
@Component({
  selector: 'app-hp-box',
  templateUrl: './hp-box.html',
  styleUrl: './hp-box.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'cb-box' },
})
export class HpBoxComponent {
  readonly member = input.required<BattleMember>();
  readonly name = input.required<string>();
  /** The one of the player */
  readonly own = input(false);
  readonly exp = input(0);

  protected readonly gender = computed(() => genderSign(this.member()));
  protected readonly ratio = computed(() => this.member().hp / this.member().maxHp);
  protected readonly color = computed(() => hpColor(this.ratio()));
  protected readonly status = computed(() => {
    const id = this.member().status;
    if (!id) {
      return null;
    }
    const labelKey = `battleStatusLabel.${id}` as const;
    return { labelKey, tagKey: `battleStatusTag.${id}` as const, ...STATUS_STYLES[id] };
  });
}
