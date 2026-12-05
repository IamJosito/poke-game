import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { AuthStore } from '../store/auth.store';
import { CaptureStore } from '../store/capture.store';
import { PokemonStore } from '../store/pokemon.store';
import { PokemonCardComponent } from './PokemonCard/pokemon-card';

@Component({
  selector: 'app-pokedex',
  templateUrl: './pokedex.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Button, PokemonCardComponent],
})
export class PokedexComponent {
  protected readonly pokemonStore = inject(PokemonStore);
  protected readonly captureStore = inject(CaptureStore);
  protected readonly authStore = inject(AuthStore);
}
