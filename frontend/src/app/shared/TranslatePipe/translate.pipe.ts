import { inject, Pipe, PipeTransform } from '@angular/core';
import { TranslationKey, TranslationParams } from '../../i18n/translations';
import { LanguageService } from '../../services/language.service';

/** `{{ 'captcha.title' | translate: { name } }}` */
@Pipe({
  name: 'translate',
  // Impure: the same key gives another text after changing the language
  pure: false,
})
export class TranslatePipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(key: TranslationKey, params?: TranslationParams): string {
    return this.language.translate(key, params);
  }
}
