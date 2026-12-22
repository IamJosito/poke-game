import { inject, Pipe, PipeTransform } from '@angular/core';
import { LanguageService } from '../../services/language.service';
import { formatAmount } from '../Reputation/format-amount';

/** `{{ price | amount }}`: a quantity with the thousands apart, as the language of the app writes them */
@Pipe({
  name: 'amount',
  // Impure: the same quantity is written another way after changing the language
  pure: false,
})
export class AmountPipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(value: number | null | undefined): string {
    return value === null || value === undefined
      ? ''
      : formatAmount(value, this.language.language());
  }
}
