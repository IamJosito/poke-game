import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LanguageSelectorComponent } from '../shared/LanguageSelector/language-selector';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { artistCredits, SPRITES_SOURCE } from '../Trainer/catalog/catalog';
import { trainerSpriteName } from '../transformer/trainer.transformer';

/** Options of the app, and the credits of what it shows */
@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ScreenComponent, LanguageSelectorComponent],
})
export class SettingsComponent {
  protected readonly source = SPRITES_SOURCE;
  protected readonly credits = artistCredits().map(({ artist, sprites }) => ({
    artist,
    count: sprites.length,
    names: sprites.map(trainerSpriteName).join(', '),
  }));
}
