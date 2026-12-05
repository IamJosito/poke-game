import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationKey } from '../i18n/translations';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { AuthStore } from '../store/auth.store';
import { WildEncounterComponent } from './WildEncounter/wild-encounter';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';

@Component({
  selector: 'app-minigames',
  templateUrl: './minigames.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink, ScreenComponent, WildEncounterComponent],
})
export class MinigamesComponent {
  protected readonly authStore = inject(AuthStore);
  protected readonly upcoming: { nameKey: TranslationKey; descriptionKey: TranslationKey }[] = [
    { nameKey: 'minigames.circleName', descriptionKey: 'minigames.circleDescription' },
    { nameKey: 'minigames.memoryName', descriptionKey: 'minigames.memoryDescription' },
    { nameKey: 'minigames.reflexesName', descriptionKey: 'minigames.reflexesDescription' },
  ];
}
