import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionStorageService } from '../../services/session-storage.service';
import { FullscreenButtonComponent } from '../FullscreenButton/fullscreen-button';
import { LanguageSelectorComponent } from '../LanguageSelector/language-selector';
import { PokeBallComponent } from '../PokeBall/poke-ball';
import { SoundToggleComponent } from '../SoundToggle/sound-toggle';
import { UpcomingMenuComponent } from '../UpcomingMenu/upcoming-menu';
import { TrainerMenuComponent } from '../TrainerMenu/trainer-menu';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/**
 * Frame shared by every page: title bar, body and bottom bar. Project extra content with
 * the `screenStatus` (title bar) and `screenActions` (bottom bar) attributes.
 */
@Component({
  selector: 'app-screen',
  templateUrl: './screen.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    RouterLink,
    UpcomingMenuComponent,
    PokeBallComponent,
    LanguageSelectorComponent,
    TrainerMenuComponent,
    FullscreenButtonComponent,
    SoundToggleComponent,
  ],
  host: { class: 'flex h-dvh flex-col bg-dex-sky' },
})
export class ScreenComponent {
  /** Logged in users get their trainer menu in the bottom left corner */
  protected readonly user = inject(SessionStorageService).user;

  readonly heading = input.required<string>();
  /** Route of the "Back" action, which is hidden without it */
  readonly backLink = input<string | null>(null);
  /** Off where the user cannot go anywhere yet, like the loading screen */
  readonly trainerMenu = input(true);
}
