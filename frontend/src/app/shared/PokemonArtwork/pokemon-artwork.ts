import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Pokemon } from '../../models/pokemon.model';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';

/** Large artwork of a Pokémon, shown as a black silhouette while it is undiscovered */
@Component({
  selector: 'app-pokemon-artwork',
  templateUrl: './pokemon-artwork.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, NgOptimizedImage],
  host: { class: 'relative flex min-h-0 items-center justify-center' },
})
export class PokemonArtworkComponent {
  readonly pokemon = input.required<Pokemon>();
  readonly discovered = input(false);
}
