import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { LanguageService } from '../services/language.service';
import { SessionStorageService } from '../services/session-storage.service';
import { AccountSettingsComponent } from './Account/account-settings.component';
import { PgIconComponent, PgIconName } from '../shared/PgIcon/pg-icon';
import { ThemeSettingsComponent } from './Theme/theme-settings.component';
import { SoundStyleSettingsComponent } from './SoundStyle/sound-style-settings.component';
import { SoundService } from '../sound/sound.service';
import { SegmentedControlComponent } from '../shared/SegmentedControl/segmented-control';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { MOTION_LEVELS, MotionLevel, MotionStore } from '../store/motion.store';
import { Language, LANGUAGES } from '../i18n/translations';
import { TrainerStore } from '../store/trainer.store';
import { artistCredits } from '../Trainer/catalog/artist-credits';
import { SPRITES_SOURCE } from '../Trainer/catalog/catalog';
import { trainerSpriteName } from '../transformer/trainer.transformer';
import { PatchNotesService } from '../PatchNotes/patch-notes.service';
import { APP_VERSION } from '../version';
import { AUTHOR_INSTAGRAM_URL, PROJECT_URL } from './project-links';

const SECTIONS = ['visual', 'sound', 'account', 'credits'] as const;
type Section = (typeof SECTIONS)[number];

const LEVEL_NAMES = {
  all: 'settings.motionAll',
  reduced: 'settings.motionReduced',
  none: 'settings.motionNone',
} as const;

const SECTION_NAMES = {
  visual: 'settings.visual',
  sound: 'sound.heading',
  account: 'account.heading',
  credits: 'credits.heading',
} as const;

const SECTION_ICONS: Record<Section, PgIconName> = {
  visual: 'eye',
  sound: 'soundOn',
  account: 'card',
  credits: 'star',
};

const SWITCHES = [
  { id: 'effects', name: 'sound.effects', hint: 'settings.effectsHint' },
  { id: 'music', name: 'sound.music', hint: 'settings.musicHint' },
] as const;

/** Options of the app, by section, and the credits of what it shows */
@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PgIconComponent,
    TranslatePipe,
    ScreenComponent,
    AccountSettingsComponent,
    ThemeSettingsComponent,
    SoundStyleSettingsComponent,
    SegmentedControlComponent,
  ],
})
export class SettingsComponent {
  protected readonly sound = inject(SoundService);
  protected readonly motion = inject(MotionStore);
  protected readonly language = inject(LanguageService);
  private readonly trainer = inject(TrainerStore);
  private readonly session = inject(SessionStorageService);
  protected readonly patchNotes = inject(PatchNotesService);

  /** The account is only there, and can only be changed, while logged in */
  protected readonly sections = computed(() =>
    SECTIONS.filter((section) => section !== 'account' || !!this.session.token()),
  );
  protected readonly sectionNames = SECTION_NAMES;
  protected readonly sectionIcons = SECTION_ICONS;
  protected readonly chosen = signal<Section>('visual');
  /** Logging out leaves the account section, which is gone */
  protected readonly section = computed(() =>
    this.sections().includes(this.chosen()) ? this.chosen() : 'visual',
  );
  protected readonly levels = computed(() =>
    MOTION_LEVELS.map((id) => ({ id, label: this.language.translate(LEVEL_NAMES[id]) })),
  );
  protected readonly levelName = computed(() =>
    this.language.translate(LEVEL_NAMES[this.motion.level()]).toLowerCase(),
  );
  protected readonly languages = LANGUAGES.map(({ code, name }) => ({ id: code, label: name }));
  protected readonly switches = SWITCHES;
  /** The volume on the slider, from 0 to 100, which is shown while it is dragged */
  protected readonly volume = linkedSignal(() => Math.round(this.sound.settings().volume * 100));
  protected readonly source = SPRITES_SOURCE;
  protected readonly version = APP_VERSION;
  protected readonly projectUrl = PROJECT_URL;
  protected readonly instagramUrl = AUTHOR_INSTAGRAM_URL;
  protected readonly credits = artistCredits().map(({ artist, sprites }) => ({
    artist,
    count: sprites.length,
    names: sprites.map(trainerSpriteName).join(', '),
  }));

  protected chooseLevel(level: string): void {
    this.motion.choose(level as MotionLevel);
    this.sound.play('select');
  }

  protected chooseLanguage(language: string): void {
    if (language !== this.language.language()) {
      this.language.use(language as Language);
      void this.trainer.change({ language: language as Language });
    }
  }

  protected flip(setting: 'effects' | 'music'): void {
    this.sound.update({ [setting]: !this.sound.settings()[setting] });
    this.sound.play('select');
  }

  /** The slider goes from 0 to 100; the effects play so the new volume is heard */
  protected setVolume(event: Event): void {
    this.sound.update({ volume: Number((event.target as HTMLInputElement).value) / 100 });
    this.sound.play('select');
  }
}
