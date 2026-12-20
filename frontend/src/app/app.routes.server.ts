import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // The admin panel needs a session, which only the browser has
  {
    path: 'admin/**',
    renderMode: RenderMode.Client,
  },
  // The Pokémon to train are the ones of the account, which only the browser knows
  {
    path: 'training',
    renderMode: RenderMode.Client,
  },
  // A battle is the one of the account, which only the browser knows
  {
    path: 'battle',
    renderMode: RenderMode.Client,
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
