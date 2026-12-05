import { Component, inject } from '@angular/core';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Select } from 'primeng/select';
import { FormsModule } from '@angular/forms';
import { PokemonStore } from '../../store/pokemon.store';
import { MinimumPokemon } from '../../models/pokemon.model';

@Component({
  selector: 'app-view-pokemons',
  templateUrl: './view-pokemons.component.html',
  imports: [Card, Button, Select, FormsModule],
})
export class ViewPokemonsComponent {
  private readonly pokemonStore = inject(PokemonStore);
  selectedPokemon: MinimumPokemon | null = null;
  pokemons = this.pokemonStore.pokemons;
  loading = this.pokemonStore.loading;
  error = this.pokemonStore.error;

  fetchPokemons() {
    this.pokemonStore.fetchMinimumPokemons();
  }
}
