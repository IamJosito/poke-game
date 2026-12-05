import { DecimalPipe, NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Pokemon } from '../../models/pokemon.model';
import { PokeBallComponent } from '../../shared/PokeBall/poke-ball';

/** Row of the Pokédex list */
@Component({
  selector: 'app-pokedex-entry',
  templateUrl: './pokedex-entry.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, NgOptimizedImage, PokeBallComponent],
  // Positioned so the screen reader text stays inside the scrolling list
  host: { class: 'relative block' },
})
export class PokedexEntryComponent {
  readonly pokemon = input.required<Pokemon>();
  /** Undiscovered Pokémon show as a black silhouette with their name hidden */
  readonly discovered = input(false);
  readonly selected = input(false);
}
