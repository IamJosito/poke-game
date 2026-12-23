import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { BattleMember, BattleStat } from '../models/battle.model';
import { TranslationKey } from '../i18n/translations';
import { LanguageService } from '../services/language.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { genderSign, hpClass, STAT_NAMES, STATUS_STYLES } from './battle-view';

/** The most chips the row of states of the box has room for: with the status among them */
export const CHIPS = { desktop: 5, phone: 3 };

/** The box of HP: name and level, the bar, the status and the stages, and, for the player's, the numbers and the experience */
@Component({
  selector: 'app-hp-box',
  templateUrl: './hp-box.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'pg-hp' },
})
export class HpBoxComponent {
  private readonly language = inject(LanguageService);

  readonly member = input.required<BattleMember>();
  readonly name = input.required<string>();
  /** The one of the player: it also has the numbers and the experience */
  readonly own = input(false);
  readonly exp = input(0);
  /** Off where nobody gains any: the bar is not seen, but its place is kept */
  readonly experience = input(true);
  readonly phone = input(false);

  protected readonly gender = computed(() => genderSign(this.member()));
  protected readonly ratio = computed(() => this.member().hp / this.member().maxHp);
  protected readonly barClass = computed(() => hpClass(this.ratio()));

  /** The row of states is always there. The status comes first, then one chip per stage */
  private readonly chips = computed(() => {
    const member = this.member();
    const chips: {
      id: string;
      text: string;
      label: string;
      status: boolean;
      up: boolean;
      bg?: string;
      fg?: string;
    }[] = [];
    if (member.status) {
      const style = STATUS_STYLES[member.status];
      chips.push({
        id: 'status',
        text: this.language.translate(`battleStatusTag.${member.status}` as TranslationKey),
        label: this.language.translate(`battleStatusLabel.${member.status}` as TranslationKey),
        status: true,
        up: false,
        bg: style.bg,
        fg: style.fg,
      });
    }
    const stages = member.stages ?? {};
    for (const stat of Object.keys(STAT_NAMES) as BattleStat[]) {
      const stage = stages[stat];
      if (!stage) {
        continue;
      }
      const name = STAT_NAMES[stat];
      const arrow = stage > 0 ? '↑' : '↓';
      chips.push({
        id: stat,
        text: `${this.language.translate(`battleStatChip.${name}` as TranslationKey)} ${arrow.repeat(Math.abs(stage))}`,
        label: `${this.language.translate(`battleStatNames.${name}` as TranslationKey)} ${stage > 0 ? '+' : '−'}${Math.abs(stage)}`,
        status: false,
        up: stage > 0,
      });
    }
    return chips;
  });

  private readonly max = computed(() => (this.phone() ? CHIPS.phone : CHIPS.desktop));
  protected readonly shown = computed(() => this.chips().slice(0, this.max()));
  /** What does not fit is told as «+2» */
  protected readonly more = computed(() => {
    const hidden = this.chips().slice(this.max());
    return hidden.length
      ? { count: hidden.length, label: hidden.map((chip) => chip.label).join(', ') }
      : null;
  });
}
