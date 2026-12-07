import { Routes } from '@angular/router';
import { withTheme } from './theme/with-theme';

export const routes: Routes = [
  {
    path: '',
    title: 'titles.home',
    loadComponent: () => import('./Home/home.component').then((m) => m.HomeComponent),
  },
  // Logging in is a dialog over any page now; the old addresses lead to the main menu
  { path: 'login', redirectTo: '' },
  { path: 'register', redirectTo: '' },
  {
    path: 'pokedex',
    title: 'titles.pokedex',
    loadComponent: () =>
      withTheme(import('./Pokedex/pokedex.component')).then((m) => m.PokedexComponent),
  },
  {
    path: 'minigames',
    title: 'titles.minigames',
    loadComponent: () =>
      withTheme(import('./Minigames/minigames.component')).then((m) => m.MinigamesComponent),
  },
  {
    path: 'arcade',
    title: 'titles.arcade',
    loadComponent: () =>
      withTheme(import('./Arcade/arcade.component')).then((m) => m.ArcadeComponent),
  },
  {
    path: 'shop',
    title: 'titles.shop',
    loadComponent: () => import('./Shop/shop.component').then((m) => m.ShopComponent),
  },
  {
    path: 'settings',
    title: 'titles.settings',
    loadComponent: () => import('./Settings/settings.component').then((m) => m.SettingsComponent),
  },
  { path: '**', redirectTo: '' },
];
