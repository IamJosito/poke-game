import { Routes } from '@angular/router';
import { AdminComponent } from './admin.component';

/** The sections of the admin panel, each with its own screen */
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'users' },
      {
        path: 'users',
        title: 'titles.adminUsers',
        loadComponent: () => import('./Users/admin-users').then((m) => m.AdminUsersComponent),
      },
      {
        path: 'resources',
        title: 'titles.adminResources',
        loadComponent: () =>
          import('./Resources/admin-resources').then((m) => m.AdminResourcesComponent),
      },
      {
        path: 'sets',
        title: 'titles.adminSets',
        loadComponent: () => import('./Sets/admin-sets').then((m) => m.AdminSetsComponent),
      },
      {
        path: 'history',
        title: 'titles.adminHistory',
        loadComponent: () => import('./History/admin-history').then((m) => m.AdminHistoryComponent),
      },
    ],
  },
];
