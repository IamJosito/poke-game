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
  // Which zones are open depends on the account, which only the browser knows
  {
    path: 'battles/**',
    renderMode: RenderMode.Client,
  },
  {
    path: 'battles',
    renderMode: RenderMode.Client,
  },
  // The medals and the Pokémon are the ones of the account, which only the browser knows
  {
    path: 'leaders/**',
    renderMode: RenderMode.Client,
  },
  {
    path: 'leaders',
    renderMode: RenderMode.Client,
  },
  // Only an account chooses a starter, which only the browser has
  {
    path: 'starter',
    renderMode: RenderMode.Client,
  },
  // Its guard asks for the tokens of the account, which only the browser knows
  {
    path: 'shop/tokens',
    renderMode: RenderMode.Client,
  },
  {
    path: 'shop/tokens/earn',
    renderMode: RenderMode.Client,
  },
  // Its guard asks for a session, which only the browser has
  {
    path: 'reputation',
    renderMode: RenderMode.Client,
  },
  // The friends are the ones of the account, which only the browser knows
  {
    path: 'friends/:id/card',
    renderMode: RenderMode.Client,
  },
  {
    path: 'friends/teams',
    renderMode: RenderMode.Client,
  },
  {
    path: 'friends/teams/:teamId',
    renderMode: RenderMode.Client,
  },
  // Which Pokémon has a screen depends on what the trainer caught
  {
    path: 'pokedex/:id',
    renderMode: RenderMode.Client,
  },
  // The copies are the ones of the trainer, which only the browser knows
  {
    path: 'box/:copyId',
    renderMode: RenderMode.Client,
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
