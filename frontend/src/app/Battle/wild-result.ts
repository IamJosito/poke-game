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
import { LanguageService } from '../services/language.service';
import { BoldTextComponent } from '../shared/BoldText/bold-text';
import { HeldItemIconComponent } from '../shared/HeldItems/held-item-icon';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { formatAmount } from '../shared/Reputation/format-amount';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { TypeLabelComponent } from '../shared/TypeLabel/type-label';
import { ShinyChain } from '../models/battle.model';
import { ResultView, WildView } from './battle-view';
import { BoostTagComponent } from '../shared/Reputation/Tiers/boost-tag';

/** What came of the battle with a wild Pokémon, caught or knocked out, in the block under the scene */
@Component({
  selector: 'app-wild-result',
  templateUrl: './wild-result.html',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BoldTextComponent,
    HeldItemIconComponent,
    PgIconComponent,
    RouterLink,
    TranslatePipe,
    TypeLabelComponent,
    BoostTagComponent,
  ],
  host: { class: 'pg-out', role: 'status', 'data-bt': 'card', '[class.pg-tight]': 'tight()' },
})
export class WildResultComponent {
  private readonly language = inject(LanguageService);

  readonly result = input.required<ResultView>();
  readonly wild = input.required<WildView>();
  /** Where «Back» leads */
  readonly exitLink = input('/');
  /** The buttons wait, dimmed, until everything has been told */
  readonly ready = input(false);
  readonly phone = input(false);
  readonly again = output<void>();
  /** The shiny chain with this capture counted, with the upgrade that keeps it */
  readonly chain = input<ShinyChain | null>(null);

  /** What the catch paid, with the token of a shiny one */
  protected readonly money = computed(() => {
    const earned = this.wild().caught?.earned;
    return earned
      ? `+₽${formatAmount(earned.pokedollars, this.language.language())}` +
          (earned.shinyTokens ? ` · +${earned.shinyTokens} ✦` : '')
      : '';
  });

  /** What the chain adds now, which only a capture tells */
  protected readonly chainCell = computed(() => {
    const chain = this.wild().caught ? this.chain() : null;
    if (!chain) {
      return null;
    }
    const percent = new Intl.NumberFormat(this.language.language()).format(chain.percent);
    return {
      label: this.language.translate(this.phone() ? 'battle.chainCellLong' : 'battle.chainCell', {
        count: chain.length,
      }),
      value: this.language.translate('battle.chainValue', { percent }),
    };
  });

  protected readonly cells = computed(() => {
    const { experience, reputation } = this.result();
    const caught = this.wild().caught;
    const text = this.language.translate.bind(this.language);
    return [
      ...(caught
        ? [
            {
              key: 'pokedex',
              label: 'common.pokedex' as const,
              value: text(caught.isNew ? 'battle.newEntry' : 'battle.knownEntry'),
            },
            {
              key: 'copy',
              label: 'battle.copyLabel' as const,
              value:
                caught.copy === null
                  ? text(caught.full ? 'battle.boxesFull' : 'battle.notKept')
                  : text('battle.copyNumber', { count: caught.copy }),
            },
          ]
        : []),
      { key: 'experience', label: 'battle.experience' as const, value: `+${experience} EXP` },
      { key: 'reputation', label: 'battle.reputation' as const, value: `+${reputation} REP` },
      // On phones it is next to the name, where it needs no other row
      ...(this.phone() || !caught
        ? []
        : [{ key: 'money', label: 'battle.money' as const, value: this.money() }]),
    ];
  });

  /** On phones the items and berries only fit with everything closer together */
  protected readonly tight = computed(() => this.phone() && !!this.result().berries);
}
