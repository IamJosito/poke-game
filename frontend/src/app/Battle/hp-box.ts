import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { BattleMember } from '../models/battle.model';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { genderSign, hpColor, STATUS_STYLES } from './battle-view';
import { StatChipsComponent } from './stat-chips';

/** The box of HP as HeartGold draws it; the player's also has the numbers and the experience */
@Component({
  selector: 'app-hp-box',
  templateUrl: './hp-box.html',
  styleUrl: './hp-box.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, TranslatePipe, StatChipsComponent],
  host: { class: 'cb-box' },
})
export class HpBoxComponent {
  readonly member = input.required<BattleMember>();
  readonly name = input.required<string>();
  /** The one of the player */
  readonly own = input(false);
  readonly exp = input(0);
  /** On the phone the status of the player goes beside the stats, not beside the name */
  readonly phone = input(false);

  protected readonly tagBesideStats = computed(() => this.own() && this.phone());
  protected readonly hasStages = computed(() =>
    Object.values(this.member().stages ?? {}).some(Boolean),
  );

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
