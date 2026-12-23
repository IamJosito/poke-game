import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { LanguageService } from '../../services/language.service';
import { PgIconComponent } from '../../shared/PgIcon/pg-icon';

/** How often the time left is looked at */
const TICK_MS = 250;

/** What is left of the turn: the server counts it, and does something at random when it runs out */
@Component({
  selector: 'app-turn-timer',
  template: `
    <span class="flex items-center gap-1.5 text-[18px] font-extrabold tabular-nums">
      <app-pg-icon name="clock" [size]="18" />{{ clock() }}
    </span>
    <span
      class="pg-bar"
      style="height: 10px; margin-top: 4px; background: var(--track); border-color: var(--line2)"
    >
      <i [style.width.%]="(left() / total()) * 100"></i>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PgIconComponent],
  host: {
    class: 'fb-timer',
    role: 'timer',
    '[attr.aria-label]': 'label()',
  },
})
export class TurnTimerComponent {
  /** When it ends, in the time of `performance.now()` */
  readonly endsAt = input.required<number>();
  /** How long the turn is, in milliseconds */
  readonly total = input.required<number>();

  private readonly language = inject(LanguageService);
  private readonly now = signal(performance.now());
  protected readonly left = computed(() =>
    Math.min(this.total(), Math.max(0, this.endsAt() - this.now())),
  );
  protected readonly seconds = computed(() => Math.ceil(this.left() / 1000));
  protected readonly clock = computed(
    () => `${Math.floor(this.seconds() / 60)}:${`${this.seconds() % 60}`.padStart(2, '0')}`,
  );

  protected readonly label = computed(() =>
    this.language.translate('friendBattle.timeLeft', { seconds: this.seconds() }),
  );

  constructor() {
    const timer = setInterval(() => this.now.set(performance.now()), TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
