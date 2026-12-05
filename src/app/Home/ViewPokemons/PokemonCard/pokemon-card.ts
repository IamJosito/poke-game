import { Component, input } from '@angular/core';
import { Card } from 'primeng/card';
import { MinimumPokemon } from '../../../models/pokemon.model';

@Component({
  selector: 'app-pokemon-card',
  templateUrl: './pokemon-card.html',
  imports: [Card],
})
export class PokemonCardComponent {
  readonly pokemon = input.required<MinimumPokemon>();
}
