import { faTrophy } from '@fortawesome/free-solid-svg-icons/faTrophy';
import { IconComponent } from '../shared/Icon/icon';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { TranslationKey } from '../i18n/translations';
import { CircleCatchComponent } from '../Minigames/CircleCatch/circle-catch';
import { MemoryLightsComponent } from '../Minigames/MemoryLights/memory-lights';
import { ReflexCatchComponent } from '../Minigames/ReflexCatch/reflex-catch';
import { ENCOUNTER_MODE, Minigame, WildEncounter } from '../Minigames/wild-encounter';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { ArcadeStore } from '../store/arcade.store';
import { PokemonStore } from '../store/pokemon.store';
import { GameArtComponent } from './GameArt/game-art';
import { ArcadeRankingComponent } from './Ranking/arcade-ranking';
import { RankingSheetComponent } from './RankingSheet/ranking-sheet';

type ArcadeGame = {
  id: Minigame;
  nameKey: TranslationKey;
};

/**
 * Every minigame to play for fun, with any of the 151 Pokémon. Nothing played here is kept:
 * the Pokédex only grows with the story mode.
 */
@Component({
  selector: 'app-arcade',
  templateUrl: './arcade.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IconComponent,
    TranslatePipe,
    GameArtComponent,
    ArcadeRankingComponent,
    RankingSheetComponent,
    ScreenComponent,
    CircleCatchComponent,
    MemoryLightsComponent,
    ReflexCatchComponent,
  ],
  providers: [WildEncounter, { provide: ENCOUNTER_MODE, useValue: 'arcade' }],
})
export class ArcadeComponent {
  protected readonly icons = { ranking: faTrophy };
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly encounter = inject(WildEncounter);
  protected readonly arcadeStore = inject(ArcadeStore);
  /** The sheet of the ranking, on the screens without the ranking beside the minigames */
  protected readonly rankingOpen = signal(false);
  protected readonly games: ArcadeGame[] = [
    { id: 'circle', nameKey: 'capture.title' },
    { id: 'memory', nameKey: 'memory.title' },
    { id: 'reflex', nameKey: 'reflex.title' },
  ];

  constructor() {
    // The ranking is on the list of minigames: it is read again each time the list shows up
    effect(() => {
      if (!this.encounter.game()) {
        untracked(() => void this.arcadeStore.load());
      } else {
        this.rankingOpen.set(false);
      }
    });
  }
}
