import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { TranslationKey } from '../i18n/translations';
import { BattleMember, BattleStat } from '../models/battle.model';
import { LanguageService } from '../services/language.service';
import { STAT_NAMES } from './battle-view';

/** One chip per changed stat, with as many little arrows as stages, up or down */
@Component({
  selector: 'app-stat-chips',
  template: `@for (chip of chips(); track chip.stat) {
    <span class="hb-sc" role="img" [attr.aria-label]="chip.label"
      >{{ chip.short
      }}<span class="a" aria-hidden="true">
        @for (arrow of chip.arrows; track $index) {
          <i [class]="chip.up ? 'u' : 'd'"></i>
        }</span
    ></span>
  }`,
  styleUrl: './stat-chips.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatChipsComponent {
  private readonly language = inject(LanguageService);
  readonly stages = input<BattleMember['stages']>();

  protected readonly chips = computed(() => {
    const stages = this.stages() ?? {};
    return (Object.keys(STAT_NAMES) as BattleStat[])
      .filter((stat) => stages[stat])
      .map((stat) => {
        const stage = stages[stat]!;
        const name = STAT_NAMES[stat];
        const full = this.language.translate(`battleStatNames.${name}` as TranslationKey);
        return {
          stat,
          up: stage > 0,
          short: this.language.translate(`battleStatChip.${name}` as TranslationKey),
          label: `${full} ${stage > 0 ? '+' : '−'}${Math.abs(stage)}`,
          arrows: Array.from({ length: Math.abs(stage) }),
        };
      });
  });
}
