import { UpperCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Language, LANGUAGES } from '../../i18n/translations';
import { LanguageService } from '../../services/language.service';
import { TrainerStore } from '../../store/trainer.store';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Switch between the languages of the app; the choice is kept with the account, or in this browser */
@Component({
  selector: 'app-language-selector',
  templateUrl: './language-selector.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, UpperCasePipe],
  host: { class: 'block shrink-0' },
})
export class LanguageSelectorComponent {
  protected readonly languageService = inject(LanguageService);
  private readonly trainerStore = inject(TrainerStore);
  protected readonly languages = LANGUAGES;

  protected choose(language: Language): void {
    if (language !== this.languageService.language()) {
      this.languageService.use(language);
      this.trainerStore.change({ language });
    }
  }
}
