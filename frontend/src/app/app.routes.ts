import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './guards/auth.guards';

export const routes: Routes = [
  {
    path: '',
    title: 'PokeGame',
    loadComponent: () => import('./Home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'login',
    title: 'Log in | PokeGame',
    canActivate: [guestGuard],
    loadComponent: () => import('./Auth/Login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    title: 'Sign up | PokeGame',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./Auth/Register/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'pokedex',
    title: 'Pokédex | PokeGame',
    canActivate: [authGuard],
    loadComponent: () => import('./Pokedex/pokedex.component').then((m) => m.PokedexComponent),
  },
  {
    path: 'minigames',
    title: 'Minigames | PokeGame',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./Minigames/minigames.component').then((m) => m.MinigamesComponent),
  },
  { path: '**', redirectTo: '' },
];
