import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PatchNotesService } from '../../PatchNotes/patch-notes.service';
import { APP_VERSION } from '../../version';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Where the project and its author can be found */
export const PROJECT_URL = 'https://github.com/IamJosito/poke-game';
export const AUTHOR_GITHUB_URL = 'https://github.com/IamJosito';
export const AUTHOR_INSTAGRAM_URL = 'https://www.instagram.com/i.am.josito/';

export const FOOTER_ICONS = {
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  patchNotes: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7',
};

/** The links to the project and its author, the version, and the patch notes, for the bottom bar */
@Component({
  selector: 'app-footer-info',
  templateUrl: './footer-info.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { class: 'flex items-center gap-2' },
})
export class FooterInfoComponent {
  protected readonly patchNotes = inject(PatchNotesService);
  protected readonly version = APP_VERSION;
  protected readonly icons = FOOTER_ICONS;
  protected readonly projectUrl = PROJECT_URL;
  protected readonly authorGithubUrl = AUTHOR_GITHUB_URL;
  protected readonly authorInstagramUrl = AUTHOR_INSTAGRAM_URL;
}
