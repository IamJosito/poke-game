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
const SECTION_ICONS: Record<Section, string> = {
  visual: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  sound: 'M4 9v6h4l5 4V5L8 9H4zM16 8a5 5 0 010 8M19 5a9 9 0 010 14',
  credits: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
};

/** Options of the app, by section, and the credits of what it shows */
@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
