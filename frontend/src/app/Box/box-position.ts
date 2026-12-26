import { Injectable } from '@angular/core';

/** The box on screen, so coming back from the data of a Pokémon finds the same one */
@Injectable({ providedIn: 'root' })
export class BoxPosition {
  box = 1;
}
