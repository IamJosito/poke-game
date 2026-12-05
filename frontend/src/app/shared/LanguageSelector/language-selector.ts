import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LANGUAGES } from '../../i18n/translations';
import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Switch between the languages of the app */
@Component({
  selector: 'app-language-selector',
  templateUrl: './language-selector.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'block shrink-0' },
})
export class LanguageSelectorComponent {
  protected readonly languageService = inject(LanguageService);
  protected readonly languages = LANGUAGES;
}
