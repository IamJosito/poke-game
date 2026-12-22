import { Injectable } from '@angular/core';

/** Where the Pokédex was left, so coming back from the details of a Pokémon finds the same place */
@Injectable({ providedIn: 'root' })
export class PokedexPosition {
  selectedId: number | null = null;
  scrollTop = 0;
}
