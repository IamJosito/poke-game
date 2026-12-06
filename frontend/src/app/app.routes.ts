import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './guards/auth.guards';
import { withTheme } from './theme/with-theme';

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
    loadComponent: () =>
      withTheme(import('./Auth/Login/login.component')).then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    title: 'titles.register',
    canActivate: [guestGuard],
    loadComponent: () =>
      withTheme(import('./Auth/Register/register.component')).then((m) => m.RegisterComponent),
  },
  {
    path: 'pokedex',
    title: 'titles.pokedex',
    canActivate: [authGuard],
    loadComponent: () =>
      withTheme(import('./Pokedex/pokedex.component')).then((m) => m.PokedexComponent),
  },
  {
    path: 'box',
    title: 'titles.box',
    canActivate: [authGuard],
    loadComponent: () => withTheme(import('./Box/box.component')).then((m) => m.BoxComponent),
  },
  {
    path: 'minigames',
    title: 'titles.minigames',
    canActivate: [authGuard],
    loadComponent: () =>
      withTheme(import('./Minigames/minigames.component')).then((m) => m.MinigamesComponent),
  },
  {
    path: 'arcade',
    title: 'titles.arcade',
    canActivate: [authGuard],
    loadComponent: () =>
      withTheme(import('./Arcade/arcade.component')).then((m) => m.ArcadeComponent),
  },
  {
    path: 'settings',
    title: 'titles.settings',
    canActivate: [authGuard],
    loadComponent: () => import('./Settings/settings.component').then((m) => m.SettingsComponent),
  },
  {
    path: 'patch-notes',
    title: 'titles.patchNotes',
    loadComponent: () =>
      import('./PatchNotes/patch-notes.component').then((m) => m.PatchNotesComponent),
  },
  { path: '**', redirectTo: '' },
];
