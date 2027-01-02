import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { BattleGains } from '../../models/friend-battle.model';
import { LanguageService } from '../../services/language.service';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { BoostTagComponent } from '../../shared/Reputation/Tiers/boost-tag';

/**
 * Who has won a battle against a friend and what it gave, in the block under the scene, which is as
 * big in both cases. With experience there is one more thing to tell, so the rest get closer.
 */
@Component({
  selector: 'app-friend-result',
  template: `
    <div
      class="flex min-w-0 items-center gap-2.5"
      [class.shrink-0]="!phone()"
      [style.width.px]="phone() ? null : experience() ? 220 : 270"
    >
      @if (won()) {
        <img
          src="/assets/ui/sprites/trofeo.png"
          alt=""
          width="48"
          height="48"
          class="pg-pixel h-12 w-12 shrink-0"
        />
      } @else {
        <app-pg-icon name="close" [size]="48" />
      }
      <h2
        class="m-0 min-w-0 break-words font-extrabold leading-tight"
        [style.font-size.px]="phone() ? (won() ? 24 : 22) : 23"
      >
        {{ (won() ? 'friendBattle.won' : 'friendBattle.lostTo') | translate: { name: friend() } }}
      </h2>
    </div>
    <div
      class="grid min-w-0"
      [class.flex-1]="!phone()"
      [style.gap.px]="phone() && !experience() ? 6 : 8"
      [style.grid-template-columns]="columns()"
    >
      @for (cell of cells(); track cell.key) {
        <div
          class="pg-well min-w-0"
          [class]="rows() ? 'flex items-center justify-between gap-2' : 'text-center'"
          [style.padding]="padding()"
          [attr.data-gain]="cell.key"
        >
          <span class="pg-mut min-w-0 truncate text-[13px]" [class.block]="!rows()"
            >{{ cell.label | translate: { name: friend() }
            }}<app-boost-tag [boost]="cell.key === 'reputation' ? gains().reputationBoost : null"
          /></span>
          <b
            class="shrink-0 tabular-nums"
            [class.block]="!rows()"
            [style.font-size.px]="phone() ? 17 : experience() ? 18 : 20"
            >{{ cell.value }}</b
          >
        </div>
      }
    </div>
    <button
      type="button"
      class="pg-btn"
      [class.pg-full]="phone()"
      [class.w-[180px]]="!phone()"
      [class.pg-zz]="!ready()"
      style="min-height: 48px"
      [disabled]="!ready()"
      (click)="closed.emit()"
      data-close-battle
    >
      {{ 'common.back' | translate }}
    </button>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent, TranslatePipe, BoostTagComponent],
  host: { class: 'pg-out', role: 'status', 'data-bt': 'card' },
})
export class FriendResultComponent {
  private readonly language = inject(LanguageService);

  readonly friend = input.required<string>();
  readonly won = input.required<boolean>();
  readonly gains = input.required<BattleGains>();
  /** The Pokémon of the player were fighting, and so gained experience */
  readonly experience = input(false);
  /** The way back waits, dimmed, until the end of the battle has been seen */
  readonly ready = input(false);
  readonly phone = input(false);
  readonly closed = output<void>();

  /** On a phone, one under another unless they are four */
  protected readonly rows = computed(() => this.phone() && !this.experience());

  protected readonly columns = computed(() => {
    if (this.phone()) {
      return this.experience() ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)';
    }
    return this.experience()
      ? 'repeat(3, minmax(0, 1fr)) minmax(0, 1.3fr)'
      : 'repeat(3, minmax(0, 1fr))';
  });

  protected readonly padding = computed(() => {
    if (this.phone()) {
      return this.experience() ? '6px' : '5px 10px';
    }
    return this.experience() ? '10px 2px' : '10px 6px';
  });

  protected readonly cells = computed(() => {
    const { money, reputation, pokemon, wins, losses } = this.gains();
    const number = new Intl.NumberFormat(this.language.language());
    const cells: { key: string; label: TranslationKey; value: string }[] = [
      { key: 'money', label: 'battle.money', value: `+₽${number.format(money)}` },
      { key: 'reputation', label: 'battle.reputation', value: `+${reputation} REP` },
      this.won()
        ? { key: 'tally', label: 'friendBattle.winsAgainst', value: `${wins}` }
        : { key: 'tally', label: 'friendBattle.lossesAgainst', value: `${losses}` },
    ];
    if (this.experience()) {
      const gained = pokemon.reduce((total, one) => total + one.gained, 0);
      cells.unshift({
        key: 'experience',
        label: 'battle.experience',
        value: `+${number.format(gained)} EXP`,
      });
    }
    return cells;
  });
}
