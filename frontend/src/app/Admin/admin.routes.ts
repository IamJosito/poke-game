import { Routes } from '@angular/router';
import { AdminComponent } from './admin.component';
import { adminHome, adminOnlyMatch, adminSectionGuard } from './admin.guard';

/** The sections of the admin panel, each with its own screen */
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: adminHome },
      {
        path: 'users',
        canMatch: [adminSectionGuard],
        title: 'titles.adminUsers',
        loadComponent: () => import('./Users/admin-users').then((m) => m.AdminUsersComponent),
      },
      {
        path: 'resources',
        canMatch: [adminSectionGuard],
        title: 'titles.adminResources',
        loadComponent: () =>
          import('./Resources/admin-resources').then((m) => m.AdminResourcesComponent),
      },
      {
        path: 'give-pokemon',
        canMatch: [adminSectionGuard],
        title: 'titles.adminGivePokemon',
        loadComponent: () =>
          import('./GivePokemon/give-pokemon').then((m) => m.GivePokemonComponent),
      },
      {
        path: 'sets',
        canMatch: [adminOnlyMatch],
        title: 'titles.adminSets',
        loadComponent: () => import('./Sets/admin-sets').then((m) => m.AdminSetsComponent),
      },
      {
        // For a TESTER
        path: 'sets',
        title: 'titles.adminSets',
        loadComponent: () => import('./Sets/tester-sets').then((m) => m.TesterSetsComponent),
      },
      {
        path: 'prices',
        canMatch: [adminSectionGuard],
        title: 'titles.adminPrices',
        loadComponent: () => import('./Prices/admin-prices').then((m) => m.AdminPricesComponent),
      },
      {
        path: 'history',
        canMatch: [adminSectionGuard],
        title: 'titles.adminHistory',
        loadComponent: () => import('./History/admin-history').then((m) => m.AdminHistoryComponent),
      },
    ],
  },
];
