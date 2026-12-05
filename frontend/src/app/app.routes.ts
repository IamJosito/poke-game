import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'PokeGame',
    loadComponent: () => import('./Home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'pokedex',
    title: 'Pokédex | PokeGame',
    loadComponent: () => import('./Pokedex/pokedex.component').then((m) => m.PokedexComponent),
  },
  { path: '**', redirectTo: '' },
];
