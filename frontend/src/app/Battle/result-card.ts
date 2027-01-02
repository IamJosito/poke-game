import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { LanguageService } from '../services/language.service';
import { BoldTextComponent } from '../shared/BoldText/bold-text';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { ResultView } from './battle-view';
import { BoostTagComponent } from '../shared/Reputation/Tiers/boost-tag';

/** What a battle gave and how to go on, in the block under the scene */
@Component({
  selector: 'app-result-card',
  templateUrl: './result-card.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BoldTextComponent,
    HeldItemIconComponent,
    TranslatePipe,
    RouterLink,
    PgIconComponent,
    BoostTagComponent,
  ],
  host: { class: 'pg-out', role: 'status', 'data-bt': 'card', '[class.pg-tight]': 'tight()' },
})
export class ResultCardComponent {
  private readonly language = inject(LanguageService);

  readonly result = input.required<ResultView>();
  /** What the end of the battle offers: another one, the next of the series, or the Arcade */
  readonly ending = input<'again' | 'next' | 'arcade'>('again');
  /** Who was beaten, for the line under the title */
  readonly trainerName = input('');
  /** The buttons wait, dimmed, until what the battle gave has been told */
  readonly ready = input(false);
  readonly phone = input(false);
  /** Out of the Arcade there is a way to the zones */
  readonly story = input(true);
  /** Against a wild Pokémon that could be caught */
  readonly wild = input(false);
  /** What is said of who was beaten */
  readonly beatenKey = input<TranslationKey>('battle.beaten');
  /** Where the zones to choose are */
  readonly exitLink = input('/battles/trainers');
  /** It was fought in one of them */
  readonly inZone = input(false);
  /** The percentage of extra money the streak shown gives, only in a zone */
  readonly streakBonus = input<number | null>(null);
  readonly again = output<void>();
  readonly leave = output<void>();

  protected readonly text = computed(() => {
    const { outcome, trainer } = this.result();
    return outcome === 'WON' && trainer
      ? this.language.translate(this.beatenKey(), { trainer: this.trainerName() })
      : this.language.translate(`battleOver.${outcome}`);
  });

  protected readonly cells = computed(() => {
    const view = this.result();
    const bonus = this.streakBonus();
    // The cells of the zones are more, and tell only the numbers
    const withBonus = bonus !== null;
    const cells: { key: string; label: TranslationKey; count?: number; value: string }[] = [
      {
        key: 'experience',
        label: 'battle.experience',
        value: `+${view.experience}${withBonus ? '' : ' EXP'}`,
      },
    ];
    if (view.outcome === 'WON' || view.trainer) {
      cells.push({
        key: 'reputation',
        label: 'battle.reputation',
        value: `+${view.reputation}${withBonus ? '' : ' REP'}`,
      });
    }
    if (view.trainer) {
      cells.push({ key: 'money', label: 'battle.money', value: `+₽${view.money}` });
    }
    if (view.runWins !== undefined) {
      cells.push({ key: 'run', label: 'battle.run', value: `×${view.runWins}` });
    }
    if (withBonus) {
      cells.push({
        key: 'streak',
        label: 'battle.streakCount',
        count: view.streak,
        value: this.language.translate('battle.streakExtra', { bonus }),
      });
    }
    if (view.rare) {
      // Out of the zones it takes the place of the streak, which is told under the title too
      const { wins, of } = view.rare;
      cells.push({
        key: 'rare',
        label: 'battleRare.sure',
        value:
          this.phone() || withBonus
            ? `${wins} / ${of}`
            : this.language.translate('battleRare.wins', { count: wins, of }),
      });
    } else if (view.trainer && !withBonus) {
      cells.push({ key: 'streak', label: 'battle.streak', value: `×${view.streak}` });
    }
    return cells;
  });

  protected readonly exitKey = computed((): TranslationKey => {
    if (this.inZone()) {
      return 'battle.changeZone';
    }
    return this.wild() || this.phone() ? 'common.back' : 'battle.seeZones';
  });

  protected readonly againKey = computed((): TranslationKey => {
    if (this.wild()) {
      return 'capture.another';
    }
    if (this.ending() !== 'next') {
      return 'battle.again';
    }
    return this.inZone() && this.phone() ? 'battle.nextShort' : 'battle.next';
  });

  /** On phones the berries only fit with everything closer together */
  protected readonly tight = computed(() => this.phone() && !!this.result().berries);
  protected readonly height = computed(() => (this.tight() ? 44 : 48));

  /** Buttons of the phone, side by side */
  protected readonly buttons = computed(() => (this.ending() !== 'arcade' && this.story() ? 2 : 1));
}
