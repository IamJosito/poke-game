import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./Home/ViewPokemons/view-pokemons.component').then((m) => m.ViewPokemonsComponent),
  },
];
