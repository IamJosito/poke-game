import { faEye } from '@fortawesome/free-solid-svg-icons/faEye';
import { faStar } from '@fortawesome/free-solid-svg-icons/faStar';
import { faVolumeHigh } from '@fortawesome/free-solid-svg-icons/faVolumeHigh';
import type { IconDefinition } from '@fortawesome/free-solid-svg-icons';
import { IconComponent } from '../shared/Icon/icon';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { LanguageService } from '../services/language.service';
import { SessionStorageService } from '../services/session-storage.service';
import { AccountSettingsComponent } from './Account/account-settings.component';
import { CardComponent } from '../shared/Card/card.component';
import { ThemeSettingsComponent } from './Theme/theme-settings.component';
import { SoundService } from '../sound/sound.service';
import { SegmentedControlComponent } from '../shared/SegmentedControl/segmented-control';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { MOTION_LEVELS, MotionLevel, MotionStore } from '../store/motion.store';
import { artistCredits, SPRITES_SOURCE } from '../Trainer/catalog/catalog';
import { trainerSpriteName } from '../transformer/trainer.transformer';
import { PatchNotesService } from '../PatchNotes/patch-notes.service';
import { APP_VERSION } from '../version';
import { AUTHOR_GITHUB_URL, AUTHOR_INSTAGRAM_URL, PROJECT_URL } from './project-links';

const SECTIONS = ['visual', 'sound', 'credits'] as const;
type Section = (typeof SECTIONS)[number];

const LEVEL_NAMES = {
  all: 'settings.motionAll',
  reduced: 'settings.motionReduced',
  none: 'settings.motionNone',
} as const;

const SECTION_NAMES = {
  visual: 'settings.visual',
  sound: 'sound.heading',
  credits: 'credits.heading',
} as const;

/** Eye, speaker and star, drawn with lines */
const SECTION_ICONS: Record<Section, IconDefinition> = {
  visual: faEye,
  sound: faVolumeHigh,
  credits: faStar,
};

/** Options of the app, by section, and the credits of what it shows */
@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IconComponent,
    TranslatePipe,
    ScreenComponent,
    CardComponent,
    AccountSettingsComponent,
    ThemeSettingsComponent,
    SegmentedControlComponent,
  ],
})
export class SettingsComponent {
  protected readonly sound = inject(SoundService);
  protected readonly motion = inject(MotionStore);
  private readonly language = inject(LanguageService);

  protected readonly sections = SECTIONS;
  protected readonly sectionNames = SECTION_NAMES;
  protected readonly sectionIcons = SECTION_ICONS;
  protected readonly section = signal<Section>('visual');
  protected readonly levels = computed(() =>
    MOTION_LEVELS.map((id) => ({ id, label: this.language.translate(LEVEL_NAMES[id]) })),
  );
  protected readonly levelName = computed(() =>
    this.language.translate(LEVEL_NAMES[this.motion.level()]).toLowerCase(),
  );
  /** The account can only be changed while logged in */
  protected readonly session = inject(SessionStorageService);
  protected readonly source = SPRITES_SOURCE;
  protected readonly patchNotes = inject(PatchNotesService);
  protected readonly version = APP_VERSION;
  protected readonly projectUrl = PROJECT_URL;
  protected readonly authorGithubUrl = AUTHOR_GITHUB_URL;
  protected readonly authorInstagramUrl = AUTHOR_INSTAGRAM_URL;
  protected readonly credits = artistCredits().map(({ artist, sprites }) => ({
    artist,
    count: sprites.length,
    names: sprites.map(trainerSpriteName).join(', '),
  }));

  protected chooseLevel(level: string): void {
    this.motion.choose(level as MotionLevel);
    this.sound.play('select');
  }

  protected toggle(setting: 'effects' | 'music', event: Event): void {
    this.sound.update({ [setting]: (event.target as HTMLInputElement).checked });
    this.sound.play('select');
  }

  /** The slider goes from 0 to 100; the effects play so the new volume is heard */
  protected setVolume(event: Event): void {
    this.sound.update({ volume: Number((event.target as HTMLInputElement).value) / 100 });
    this.sound.play('select');
  }
}
