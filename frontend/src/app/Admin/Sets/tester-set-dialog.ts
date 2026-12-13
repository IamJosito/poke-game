import { faHourglassHalf } from '@fortawesome/free-solid-svg-icons/faHourglassHalf';
import { IconComponent } from '../../shared/Icon/icon';
import { DecimalPipe } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TesterSet } from '../../models/admin.model';
import { LanguageService } from '../../services/language.service';
import { formatDay, isPeriodReset, periodText } from '../../shared/LimitEditor/limit-text';
import { resourceView } from '../../shared/resources/resource-view';
import { TranslatePipe } from '../../shared/TranslatePipe/translate.pipe';
import { UsesRingComponent } from '../../shared/UsesRing/uses-ring';
import { PokemonStore } from '../../store/pokemon.store';

/** What came of the last use */
export type UseResult = { message: string; failed: boolean };

const TICK_MS = 1000;

/**
 * A set as a TESTER sees it: what it gives, which scrolls on its own, how long until the uses come
 * back and the button to apply it.
 */
@Component({
  selector: 'app-tester-set-dialog',
  templateUrl: './tester-set-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TranslatePipe, DecimalPipe, UsesRingComponent],
})
export class TesterSetDialogComponent {
  protected readonly hourglass = faHourglassHalf;
  private readonly languageService = inject(LanguageService);
  private readonly pokemonStore = inject(PokemonStore);

  readonly set = input.required<TesterSet>();
  /** How far ahead the clock of the server is, in milliseconds */
  readonly offset = input.required<number>();
  readonly busy = input(false);
  readonly result = input<UseResult | null>(null);
  readonly applied = output<void>();
  readonly closed = output<void>();

  private readonly time = signal(Date.now());
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly lines = computed(() =>
    this.set().resources.map((resource) => ({
      ...resourceView(resource, this.languageService, this.pokemonStore.pokemons())!,
      quantity: resource.quantity,
    })),
  );
  protected readonly expiry = computed(() => {
    const { reset, to } = this.set().limit;
    return reset === 'DATES' && to ? formatDay(to, this.languageService) : null;
  });
  protected readonly resetLine = computed(() => {
    const { reset, every } = this.set().limit;
    if (!isPeriodReset(reset)) {
      return this.languageService.translate('testerSets.resetsDaily');
    }
    const period = periodText(reset, every ?? 1, this.languageService);
    return this.languageService.translate('testerSets.resetsEvery', { period });
  });
  /** `null` while no period is running */
  protected readonly countdown = computed(() => {
    const { resetsAt } = this.set();
    if (!resetsAt) {
      return null;
    }
    const left = Math.max(0, Math.ceil((Date.parse(resetsAt) - this.now()) / 1000));
    const days = Math.floor(left / 86_400);
    const time = [Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60]
      .map((part) => String(part).padStart(2, '0'))
      .join(':');
    return days ? this.languageService.translate('testerSets.countdownDays', { days, time }) : time;
  });
  /** Share of the period gone by, from 0 to 100 */
  protected readonly elapsed = computed(() => {
    const { periodStartedAt, resetsAt } = this.set();
    if (!periodStartedAt || !resetsAt) {
      return 0;
    }
    const start = Date.parse(periodStartedAt);
    const share = (this.now() - start) / (Date.parse(resetsAt) - start);
    return Math.round(Math.min(1, Math.max(0, share)) * 100);
  });

  constructor() {
    const timer = setInterval(() => this.time.set(Date.now()), TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    // A modal dialog traps the focus. `showModal` is missing in the test DOM
    afterNextRender(() => this.dialog().nativeElement.showModal?.());
  }

  protected close(event?: Event): void {
    event?.preventDefault();
    this.closed.emit();
  }

  private now(): number {
    return this.time() + this.offset();
  }
}
