import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { TranslationKey } from '../i18n/translations';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';
import { CircleCatchComponent } from './CircleCatch/circle-catch';
import { habitatGround, habitatImage } from './CircleCatch/habitat';
import { MemoryLightsComponent } from './MemoryLights/memory-lights';
import { ReflexCatchComponent } from './ReflexCatch/reflex-catch';
import { WildEncounter } from './wild-encounter';

/** The tall grass, where each wild Pokémon comes with one of the minigames */
@Component({
  selector: 'app-minigames',
  templateUrl: './minigames.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    RouterLink,
    Button,
    ScreenComponent,
    CircleCatchComponent,
    MemoryLightsComponent,
    ReflexCatchComponent,
  ],
  providers: [WildEncounter],
})
export class MinigamesComponent {
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly captureStore = inject(CaptureStore);
  protected readonly encounter = inject(WildEncounter);
  protected readonly background = habitatImage('meadow');
  protected readonly ground = habitatGround('meadow');
  protected readonly upcoming: { nameKey: TranslationKey; descriptionKey: TranslationKey }[] = [
    { nameKey: 'minigames.captureBarName', descriptionKey: 'minigames.captureBarDescription' },
    { nameKey: 'minigames.rangerName', descriptionKey: 'minigames.rangerDescription' },
  ];
  /** Features announced for future updates, besides the minigames above */
  protected readonly news = (
    ['shop', 'balls', 'pokemon', 'market', 'reputation', 'shiny', 'arcade'] as const
  ).map((id) => ({
    id,
    nameKey: `news.${id}Name` as const,
    descriptionKey: `news.${id}Description` as const,
  }));
}
