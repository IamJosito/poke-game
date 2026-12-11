import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { SessionStorageService } from '../services/session-storage.service';
import { AccountSettingsComponent } from './Account/account-settings.component';
import { CardComponent } from '../shared/Card/card.component';
import { ThemeSettingsComponent } from './Theme/theme-settings.component';
import { SoundService } from '../sound/sound.service';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { artistCredits, SPRITES_SOURCE } from '../Trainer/catalog/catalog';
import { trainerSpriteName } from '../transformer/trainer.transformer';

/** Options of the app, and the credits of what it shows */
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
  ],
})
export class SettingsComponent {
  protected readonly sound = inject(SoundService);
  /** The account can only be changed while logged in */
  protected readonly session = inject(SessionStorageService);
  protected readonly source = SPRITES_SOURCE;
  protected readonly credits = artistCredits().map(({ artist, sprites }) => ({
    artist,
    count: sprites.length,
    names: sprites.map(trainerSpriteName).join(', '),
  }));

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
