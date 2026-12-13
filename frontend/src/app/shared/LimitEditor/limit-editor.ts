import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { LimitReset, SetLimit } from '../../models/admin.model';
import { LanguageService } from '../../services/language.service';
import { DateRange, DateRangePickerComponent } from '../DateRangePicker/date-range-picker';
import { QuantityStepperComponent } from '../QuantityStepper/quantity-stepper';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { isPeriodReset, LIMIT_MAX, limitPhrase } from './limit-text';

/** How often a TESTER may apply a set: the uses and when they come back */
@Component({
  selector: 'app-limit-editor',
  templateUrl: './limit-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, QuantityStepperComponent, DateRangePickerComponent],
  host: { class: 'flex flex-col gap-3' },
})
export class LimitEditorComponent {
  private readonly languageService = inject(LanguageService);

  readonly limit = input.required<SetLimit>();
  readonly changed = output<SetLimit>();

  protected readonly max = LIMIT_MAX;
  protected readonly resets: readonly { id: LimitReset; key: TranslationKey }[] = [
    { id: 'DAILY', key: 'setLimit.daily' },
    { id: 'HOURS', key: 'setLimit.hours' },
    { id: 'DAYS', key: 'setLimit.days' },
    { id: 'WEEKS', key: 'setLimit.weeks' },
    { id: 'DATES', key: 'setLimit.dates' },
  ];
  protected readonly periodic = computed(() => isPeriodReset(this.limit().reset));
  protected readonly phrase = computed(() => limitPhrase(this.limit(), this.languageService));

  protected change(changes: Partial<SetLimit>): void {
    this.changed.emit({ ...this.limit(), ...changes });
  }

  protected chooseDates({ from, to }: DateRange): void {
    this.change({ from, to });
  }
}
