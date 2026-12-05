import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageSelectorComponent } from '../LanguageSelector/language-selector';
import { PokeBallComponent } from '../PokeBall/poke-ball';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * Frame shared by every page: title bar, body and bottom bar. Project extra content with
 * the `screenStatus` (title bar) and `screenActions` (bottom bar) attributes.
 */
@Component({
  selector: 'app-screen',
  templateUrl: './screen.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, PokeBallComponent, LanguageSelectorComponent],
  host: { class: 'flex h-dvh flex-col bg-dex-sky' },
})
export class ScreenComponent {
  readonly heading = input.required<string>();
  /** Route of the "Back" action, which is hidden without it */
  readonly backLink = input<string | null>(null);
}
