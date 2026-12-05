import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { CircleCatchComponent } from './CircleCatch/circle-catch';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';

@Component({
  selector: 'app-minigames',
  templateUrl: './minigames.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, ScreenComponent, CircleCatchComponent],
})
export class MinigamesComponent {
  protected readonly upcoming: { nameKey: TranslationKey; descriptionKey: TranslationKey }[] = [
    { nameKey: 'minigames.memoryName', descriptionKey: 'minigames.memoryDescription' },
    { nameKey: 'minigames.reflexesName', descriptionKey: 'minigames.reflexesDescription' },
  ];
}
