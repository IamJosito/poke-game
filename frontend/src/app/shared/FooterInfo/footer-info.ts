import { faGithub } from '@fortawesome/free-brands-svg-icons/faGithub';
import { faInstagram } from '@fortawesome/free-brands-svg-icons/faInstagram';
import { faCode } from '@fortawesome/free-solid-svg-icons/faCode';
import { faFileLines } from '@fortawesome/free-solid-svg-icons/faFileLines';
import { IconComponent } from '../Icon/icon';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PatchNotesService } from '../../PatchNotes/patch-notes.service';
import { APP_VERSION } from '../../version';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Where the project and its author can be found */
export const PROJECT_URL = 'https://github.com/IamJosito/poke-game';
export const AUTHOR_GITHUB_URL = 'https://github.com/IamJosito';
export const AUTHOR_INSTAGRAM_URL = 'https://www.instagram.com/i.am.josito/';

const FOOTER_ICONS = {
  code: faCode,
  github: faGithub,
  instagram: faInstagram,
  patchNotes: faFileLines,
};

/** The links to the project and its author, the version, and the patch notes, for the bottom bar */
@Component({
  selector: 'app-footer-info',
  templateUrl: './footer-info.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TranslatePipe],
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
