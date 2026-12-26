import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LanguageService } from '../services/language.service';
import { PgIconComponent } from '../shared/PgIcon/pg-icon';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ActiveBerryComponent } from '../shared/Wallet/ActiveBerry/active-berry';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { AuthStore } from '../store/auth.store';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';
import { BattleEntryComponent } from '../Battle/battle-entry';
import { ballCount, BallInventoryService } from './CircleCatch/ball-inventory.service';
import { ballSpriteUrl } from './CircleCatch/balls/ball-catalog';
import { CircleCatchComponent } from './CircleCatch/circle-catch';
import { FullBoxesComponent } from './FullBoxes/full-boxes';
import { MemoryLightsComponent } from './MemoryLights/memory-lights';
import { ReflexCatchComponent } from './ReflexCatch/reflex-catch';
import { WildEncounter } from './wild-encounter';

/** The story mode: the tall grass, where the Pokémon of the Pokédex are caught */
@Component({
  selector: 'app-minigames',
  templateUrl: './minigames.component.html',
  styleUrl: './minigames.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    TranslatePipe,
    ScreenComponent,
    CircleCatchComponent,
    MemoryLightsComponent,
    ReflexCatchComponent,
    ActiveBerryComponent,
    FullBoxesComponent,
    BattleEntryComponent,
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
  protected readonly authStore = inject(AuthStore);
  private readonly language = inject(LanguageService).language;
  private readonly router = inject(Router);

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

  /** Leaves the warning of the full Boxes for the Box, where Pokémon can be released */
  protected openBox(): void {
    this.captureStore.closeFullBoxes();
    void this.router.navigateByUrl('/box');
  }
}
