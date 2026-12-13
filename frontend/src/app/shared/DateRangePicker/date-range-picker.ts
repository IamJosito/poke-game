import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { LanguageService } from '../../services/language.service';
import { formatDay } from '../LimitEditor/limit-text';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** `YYYY-MM-DD` days, both inclusive */
export type DateRange = { from: string | null; to: string | null };

/** Six weeks, so that the calendar is as tall in every month */
const CELLS = 42;
/** A Monday, to name the days of the week from */
const MONDAY = Date.UTC(2024, 0, 1);
const DAY_MS = 86_400_000;

const isoDay = (time: number): string => new Date(time).toISOString().slice(0, 10);

/**
 * Calendar of a month, in UTC, to choose a period: the first press gives its start and the second
 * its end, which may be the same day. Pressing again, or before the start, begins a new one.
 */
@Component({
  selector: 'app-date-range-picker',
  templateUrl: './date-range-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'flex flex-col gap-2' },
})
export class DateRangePickerComponent {
  private readonly languageService = inject(LanguageService);

  readonly from = input<string | null>(null);
  readonly to = input<string | null>(null);
  readonly rangeChange = output<DateRange>();

  /** The month on screen, as `YYYY-MM`: that of the start, or the current one */
  protected readonly month = linkedSignal(() => (this.from() ?? isoDay(Date.now())).slice(0, 7));
  private readonly firstDay = computed(() => Date.parse(`${this.month()}-01T00:00:00Z`));

  protected readonly title = computed(() =>
    this.format({ month: 'long', year: 'numeric' }, this.firstDay()),
  );
  protected readonly weekdays = computed(() =>
    Array.from({ length: 7 }, (_, index) =>
      this.format({ weekday: 'narrow' }, MONDAY + index * DAY_MS),
    ),
  );
  protected readonly days = computed(() => {
    const first = this.firstDay();
    // Weeks start on Monday
    const blank = (new Date(first).getUTCDay() + 6) % 7;
    const from = this.from();
    const to = this.to();
    return Array.from({ length: CELLS }, (_, index) => {
      const day = isoDay(first + (index - blank) * DAY_MS);
      if (!day.startsWith(this.month())) {
        return { index, day: null };
      }
      return {
        index,
        day,
        number: Number(day.slice(8)),
        label: formatDay(day, this.languageService),
        end: day === from || day === to,
        inside: !!from && !!to && day > from && day < to,
      };
    });
  });
  protected readonly chosen = computed(() => {
    const show = (day: string | null) => (day ? formatDay(day, this.languageService) : null);
    return { from: show(this.from()), to: show(this.to()) };
  });

  protected move(months: number): void {
    const date = new Date(this.firstDay());
    date.setUTCMonth(date.getUTCMonth() + months);
    this.month.set(isoDay(date.getTime()).slice(0, 7));
  }

  protected choose(day: string): void {
    const from = this.from();
    const starts = !from || !!this.to() || day < from;
    this.rangeChange.emit(starts ? { from: day, to: null } : { from, to: day });
  }

  private format(options: Intl.DateTimeFormatOptions, time: number): string {
    return new Intl.DateTimeFormat(this.languageService.language(), {
      ...options,
      timeZone: 'UTC',
    }).format(time);
  }
}
