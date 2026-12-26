import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FirstPokemonService } from '../services/first-pokemon.service';
import { LanguageService } from '../services/language.service';
import { SessionStorageService } from '../services/session-storage.service';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';
import { ballCount, BallInventoryService } from './CircleCatch/ball-inventory.service';
import { ballSpriteUrl } from './CircleCatch/balls/ball-catalog';
import { CircleCatchComponent } from './CircleCatch/circle-catch';
import { FullBoxesComponent } from './FullBoxes/full-boxes';
import { MemoryLightsComponent } from './MemoryLights/memory-lights';
import { ReflexCatchComponent } from './ReflexCatch/reflex-catch';
import { WildEncounter } from './wild-encounter';

/** The tall grass where Pokémon are caught with the minigames: without an account, or the first one */
@Component({
  selector: 'app-minigames',
  templateUrl: './minigames.component.html',
  styleUrl: './minigames.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    TranslatePipe,
    ScreenComponent,
    CircleCatchComponent,
    MemoryLightsComponent,
    ReflexCatchComponent,
    FullBoxesComponent,
    PgIconComponent,
  ],
  providers: [WildEncounter],
})
export class MinigamesComponent {
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly captureStore = inject(CaptureStore);
  protected readonly encounter = inject(WildEncounter);
  protected readonly phone = inject(PHONE_SCREEN)();
  private readonly inventory = inject(BallInventoryService);
  private readonly language = inject(LanguageService).language;
  private readonly router = inject(Router);
  private readonly firstPokemon = inject(FirstPokemonService);
  private readonly session = inject(SessionStorageService);

  /** The balls in the bag, with how many of each */
  protected readonly carried = computed(() => {
    const counts = this.inventory.counts();
    return this.inventory.owned().map((ball) => ({
      id: ball.name,
      label: ball.label[this.language()],
      sprite: ballSpriteUrl(ball),
      count: ballCount(counts.get(ball.name) ?? 0),
    }));
  });

  /** What to ask again when something failed on the way in */
  protected readonly retry = computed((): (() => void) | null => {
    if (this.captureStore.loadError()) {
      return () => this.captureStore.reload();
    }
    if (this.pokemonStore.error()) {
      return () => this.pokemonStore.reload();
    }
    const failed = this.encounter.failedId();
    if (failed) {
      return () => this.encounter.lookFor(failed);
    }
    return this.encounter.searchFailed() ? () => this.encounter.search() : null;
  });

  constructor() {
    // An account that has just caught its first Pokémon goes on in the battles, but only once it is
    // back from the minigame: the round is never cut short
    effect(() => {
      if (
        this.session.token() &&
        this.firstPokemon.missing() === false &&
        !this.encounter.game() &&
        !this.encounter.searching()
      ) {
        void this.router.navigateByUrl('/battles', { replaceUrl: true });
      }
    });
  }

  /** Leaves the warning of the full Boxes for the Box, where Pokémon can be released */
  protected openBox(): void {
    this.captureStore.closeFullBoxes();
    void this.router.navigateByUrl('/box');
  }
}
