import { DecimalPipe, NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Card } from 'primeng/card';
import { Pokemon } from '../../models/pokemon.model';

@Component({
  selector: 'app-pokemon-card',
  templateUrl: './pokemon-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Card, DecimalPipe, NgOptimizedImage],
})
export class PokemonCardComponent {
  readonly pokemon = input.required<Pokemon>();
  /** Undiscovered Pokémon show as a black silhouette with their name hidden */
  readonly discovered = input(false);
  /** Set it for the images visible on first paint, the rest are lazy loaded */
  readonly priority = input(false);
}
