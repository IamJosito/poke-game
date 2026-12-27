import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';
import { BattleMember, BattleStat } from '../models/battle.model';
import { TranslationKey } from '../i18n/translations';
import { LanguageService } from '../services/language.service';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { heldItem } from '../catalog/held-items';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { typeColor } from '../shared/TypeLabel/type-style';
import { genderSign, hpClass, STAT_NAMES, STATUS_STYLES } from './battle-view';

/** The most chips the row of states of the box has room for: with the status among them */
export const CHIPS = { desktop: 5, phone: 3 };
/** The same next to the balls of a trainer, which take part of the row */
export const CHIPS_WITH_BALLS = { desktop: 3, phone: 1 };

/** An item going off, and one that is being lost */
export type ItemState = 'on' | 'gone';

/** The box of HP, which opens the changes of its stats: name, types and level, the bar, the status and the stages, and, for the player's, the numbers and the experience */
@Component({
  selector: 'app-hp-box',
  templateUrl: './hp-box.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeldItemIconComponent, NgTemplateOutlet, TranslatePipe],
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
  /** While a turn is played its stats cannot be looked at */
  readonly disabled = input(false);
  readonly pressed = output<void>();
  /** What its item is doing, if anything */
  readonly itemState = input<ItemState | null>(null);

  /** The Pokémon of the trainer who has it, to show how many are left; none for a wild one */
  readonly team = input<readonly BattleMember[] | null>(null);

  /** A ball for each one, with those that have fainted at the end */
  protected readonly pips = computed(() => {
    const team = this.team();
    if (!team) {
      return null;
    }
    const left = team.filter(({ hp }) => hp > 0).length;
    return { left, balls: team.map((_, index) => index < left) };
  });

  protected readonly itemName = computed(() => {
    const item = this.member().heldItem;
    return (item && heldItem(item)?.name[this.language.language()]) || '';
  });

  /** On phones there is only room for the first letters of each one */
  protected readonly types = computed(() =>
    this.member().types.map((id) => {
      const name = this.language.translate(`types.${id}`);
      return {
        id,
        name,
        text: this.phone() ? name.slice(0, 3).toLocaleUpperCase() : name,
        color: typeColor(id),
      };
    }),
  );
  protected readonly gender = computed(() => genderSign(this.member().disguise ?? this.member()));
  protected readonly ratio = computed(() => this.member().hp / this.member().maxHp);
  protected readonly barClass = computed(() => hpClass(this.ratio()));

  /** The row of states is always there. The status comes first, then what the moves have left on it and one chip per stage */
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
    for (const { id } of member.lasting ?? []) {
      chips.push({
        id,
        text: this.language.translate(`battleLastingTag.${id}`),
        label: this.language.translate(`battleLasting.${id}`),
        status: false,
        up: false,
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

  private readonly max = computed(
    () => (this.team() ? CHIPS_WITH_BALLS : CHIPS)[this.phone() ? 'phone' : 'desktop'],
  );
  protected readonly shown = computed(() => this.chips().slice(0, this.max()));
  /** What does not fit is told as «+2» */
  protected readonly more = computed(() => {
    const hidden = this.chips().slice(this.max());
    return hidden.length
      ? { count: hidden.length, label: hidden.map((chip) => chip.label).join(', ') }
      : null;
  });
}
