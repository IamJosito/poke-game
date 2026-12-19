import { faTrophy } from '@fortawesome/free-solid-svg-icons/faTrophy';
import { IconComponent } from '../shared/Icon/icon';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { CircleCatchComponent } from '../Minigames/CircleCatch/circle-catch';
import { MemoryLightsComponent } from '../Minigames/MemoryLights/memory-lights';
import { ReflexCatchComponent } from '../Minigames/ReflexCatch/reflex-catch';
import { ENCOUNTER_MODE, Minigame, WildEncounter } from '../Minigames/wild-encounter';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { Router } from '@angular/router';
import { BattleStore } from '../store/battle.store';
import { ArcadeStore } from '../store/arcade.store';
import { PokemonStore } from '../store/pokemon.store';
import { AuthStore } from '../store/auth.store';
import { SoundService } from '../sound/sound.service';
import { streakIntensity } from '../Minigames/CircleCatch/capture-rules';
import { ARCADE_GAMES } from './arcade-games';
import { GameOverDialogComponent } from './GameOverDialog/game-over-dialog';
import { GameArtComponent } from './GameArt/game-art';
import { ArcadeRankingComponent } from './Ranking/arcade-ranking';
import { RankingSheetComponent } from './RankingSheet/ranking-sheet';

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
    GameOverDialogComponent,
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
  protected readonly authStore = inject(AuthStore);
  protected readonly battleStore = inject(BattleStore);
  private readonly router = inject(Router);
  private readonly sound = inject(SoundService);
  /** The sheet of the ranking, on the screens without the ranking beside the minigames */
  protected readonly rankingOpen = signal(false);
  protected readonly games = ARCADE_GAMES;

  constructor() {
    this.battleStore.loadTeam();
    // The ranking is on the list of minigames: it is read again each time the list shows up
    effect(() => {
      if (!this.encounter.game()) {
        untracked(() => void this.arcadeStore.load());
      } else {
        this.rankingOpen.set(false);
      }
    });
    // The music heats up with the streak of the game
    effect(() => {
      const intensity = streakIntensity(this.arcadeStore.gameCaptures());
      untracked(() => this.sound.setIntensity(intensity));
    });
    inject(DestroyRef).onDestroy(() => this.sound.setIntensity(0));
  }

  /** The battle needs an account and a Pokémon in the team */
  protected canBattle(): boolean {
    return this.battleStore.loggedIn() && this.battleStore.hasTeam();
  }

  /** The battle is its own screen; the minigames are played here */
  protected choose(game: Minigame): void {
    if (game === 'battle') {
      void this.router.navigate(['/battle'], { queryParams: { mode: 'arcade' } });
    } else {
      this.encounter.play(game);
    }
  }

  /** The ranking of the minigame just played, over the summary of its game */
  protected seeRanking(game: Minigame): void {
    void this.arcadeStore.showRanking(game);
    this.rankingOpen.set(true);
  }
}
