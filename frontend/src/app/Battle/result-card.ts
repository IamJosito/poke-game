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

/** What a battle gave and how to go on, in the block under the scene */
@Component({
  selector: 'app-result-card',
  templateUrl: './result-card.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BoldTextComponent, HeldItemIconComponent, TranslatePipe, RouterLink, PgIconComponent],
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
  /** In the story mode there is a way back to it */
  readonly story = input(true);
  /** Against a wild Pokémon that could be caught */
  readonly wild = input(false);
  readonly again = output<void>();
  readonly leave = output<void>();

  protected readonly text = computed(() => {
    const { outcome, trainer } = this.result();
    return outcome === 'WON' && trainer
      ? this.language.translate('battle.beaten', { trainer: this.trainerName() })
      : this.language.translate(`battleOver.${outcome}`);
  });

  protected readonly cells = computed(() => {
    const view = this.result();
    const cells: { key: string; label: TranslationKey; value: string }[] = [
      { key: 'experience', label: 'battle.experience', value: `+${view.experience} EXP` },
    ];
    if (view.outcome === 'WON' || view.trainer) {
      cells.push({
        key: 'reputation',
        label: 'battle.reputation',
        value: `+${view.reputation} REP`,
      });
    }
    if (view.trainer) {
      cells.push({ key: 'money', label: 'battle.money', value: `+₽${view.money}` });
    }
    if (view.runWins !== undefined) {
      cells.push({ key: 'run', label: 'battle.run', value: `×${view.runWins}` });
    }
    if (view.rare) {
      // It takes the place of the streak, which is told under the title too
      const { wins, of } = view.rare;
      cells.push({
        key: 'rare',
        label: 'battleRare.sure',
        value: this.phone()
          ? `${wins} / ${of}`
          : this.language.translate('battleRare.wins', { count: wins, of }),
      });
    } else if (view.trainer) {
      cells.push({ key: 'streak', label: 'battle.streak', value: `×${view.streak}` });
    }
    return cells;
  });

  /** On phones the berries only fit with everything closer together */
  protected readonly tight = computed(() => this.phone() && !!this.result().berries);
  protected readonly height = computed(() => (this.tight() ? 44 : 48));

  /** Buttons of the phone, side by side */
  protected readonly buttons = computed(() => (this.ending() !== 'arcade' && this.story() ? 2 : 1));
}
