import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './guards/auth.guards';

export const routes: Routes = [
  {
    path: '',
    title: 'titles.home',
    loadComponent: () => import('./Home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'login',
    title: 'titles.login',
    canActivate: [guestGuard],
    loadComponent: () => import('./Auth/Login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    title: 'titles.register',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./Auth/Register/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'pokedex',
    title: 'titles.pokedex',
    canActivate: [authGuard],
    loadComponent: () => import('./Pokedex/pokedex.component').then((m) => m.PokedexComponent),
  },
  {
    path: 'minigames',
    title: 'titles.minigames',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./Minigames/minigames.component').then((m) => m.MinigamesComponent),
  },
  {
    path: 'trainer',
    title: 'titles.trainer',
    canActivate: [authGuard],
    loadComponent: () => import('./Trainer/trainer.component').then((m) => m.TrainerComponent),
  },
  {
    path: 'settings',
    title: 'titles.settings',
    canActivate: [authGuard],
    loadComponent: () => import('./Settings/settings.component').then((m) => m.SettingsComponent),
  },
  { path: '**', redirectTo: '' },
];
