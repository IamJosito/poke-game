import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Button } from 'primeng/button';
import { ScreenComponent } from '../shared/Screen/screen.component';
import { ActiveBerryComponent } from '../shared/Wallet/ActiveBerry/active-berry';
import { TranslatePipe } from '../shared/TranslatePipe/translate.pipe';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';
import { CircleCatchComponent } from './CircleCatch/circle-catch';
import { habitatGround, habitatImage } from './CircleCatch/habitat';
import { MemoryLightsComponent } from './MemoryLights/memory-lights';
import { ReflexCatchComponent } from './ReflexCatch/reflex-catch';
import { WildEncounter } from './wild-encounter';

/** The story mode: the tall grass, where the Pokémon of the Pokédex are caught */
@Component({
  selector: 'app-minigames',
  templateUrl: './minigames.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    Button,
    ScreenComponent,
    CircleCatchComponent,
    MemoryLightsComponent,
    ReflexCatchComponent,
    ActiveBerryComponent,
  ],
  providers: [WildEncounter],
})
export class MinigamesComponent {
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly captureStore = inject(CaptureStore);
  protected readonly encounter = inject(WildEncounter);
  protected readonly background = habitatImage('meadow');
  protected readonly ground = habitatGround('meadow');
}
