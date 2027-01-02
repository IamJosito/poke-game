import { Route, Routes } from '@angular/router';
import { guestOnlyGuard } from './Auth/guest-only.guard';
import { adminGuard } from './Admin/admin.guard';
import { visitorCaptureGuard } from './Minigames/visitor-capture.guard';
import { canLeaveGuard } from './shared/can-leave.guard';
import { shinyShopGuard } from './ShinyShop/shiny-shop.guard';
import { reputationGuard } from './shared/Reputation/reputation.guard';
import { starterPageGuard, withStarter } from './Starter/starter.guard';

/** One of the screens to log in, sign up or recover the password */
function authPage(form: 'login' | 'register' | 'forgot'): Route {
  return {
    title: form === 'register' ? 'common.signUp' : 'common.logIn',
    canActivate: [guestOnlyGuard],
    data: { form },
    loadComponent: () =>
      import('./Auth/AuthPage/auth-page.component').then((m) => m.AuthPageComponent),
  };
}

export const routes: Routes = withStarter([
  {
    path: '',
    title: 'titles.home',
    loadComponent: () => import('./Home/home.component').then((m) => m.HomeComponent),
  },
  // Logging in is optional and has screens of its own, with no menu; a trainer who is in goes back
  { path: 'login', ...authPage('login') },
  { path: 'login/forgot', ...authPage('forgot') },
  { path: 'register', ...authPage('register') },
  {
    // Where an account chooses its starter, once; until then the other pages lead here
    path: 'starter',
    title: 'titles.starter',
    canActivate: [starterPageGuard],
    loadComponent: () => import('./Starter/starter.component').then((m) => m.StarterComponent),
  },
  {
    path: 'pokedex',
    title: 'titles.pokedex',
    loadComponent: () => import('./Pokedex/pokedex.component').then((m) => m.PokedexComponent),
  },
  {
    path: 'pokedex/:id',
    title: 'titles.pokedex',
    loadComponent: () =>
      import('./Pokedex/PokemonDetail/pokemon-detail').then((m) => m.PokemonDetailComponent),
  },
  {
    path: 'box',
    title: 'titles.box',
    loadComponent: () => import('./Box/box-page.component').then((m) => m.BoxPageComponent),
  },
  {
    path: 'box/:copyId',
    title: 'titles.box',
    loadComponent: () =>
      import('./Box/PokemonData/pokemon-data-page').then((m) => m.PokemonDataPageComponent),
  },
  {
    path: 'card',
    title: 'titles.card',
    loadComponent: () =>
      import('./Trainer/trainer-card-page.component').then((m) => m.TrainerCardPageComponent),
  },
  {
    path: 'card/designs',
    title: 'titles.card',
    loadComponent: () =>
      import('./Trainer/card-designs-page.component').then((m) => m.CardDesignsPageComponent),
  },
  {
    path: 'friends/:id/card',
    title: 'titles.card',
    loadComponent: () =>
      import('./Trainer/friend-card-page.component').then((m) => m.FriendCardPageComponent),
  },
  {
    path: 'friends/teams',
    title: 'titles.friendTeams',
    loadComponent: () =>
      import('./FriendTeams/friend-teams-page.component').then((m) => m.FriendTeamsPageComponent),
  },
  // `new` for one that is not saved yet
  {
    path: 'friends/teams/:teamId',
    title: 'titles.friendTeams',
    canDeactivate: [canLeaveGuard],
    loadComponent: () =>
      import('./FriendTeams/team-editor-page.component').then((m) => m.TeamEditorPageComponent),
  },
  {
    path: 'reputation',
    title: 'titles.reputation',
    canMatch: [reputationGuard],
    loadComponent: () =>
      import('./shared/Reputation/reputation-page.component').then(
        (m) => m.ReputationPageComponent,
      ),
  },
  {
    // Only without an account: with one, Pokémon are caught in the battles
    path: 'minigames',
    title: 'titles.tallGrass',
    canActivate: [visitorCaptureGuard],
    loadComponent: () =>
      import('./Minigames/minigames.component').then((m) => m.MinigamesComponent),
  },
  {
    path: 'arcade',
    title: 'titles.arcade',
    loadComponent: () => import('./Arcade/arcade.component').then((m) => m.ArcadeComponent),
  },
  {
    path: 'idle',
    title: 'titles.idle',
    loadComponent: () => import('./Idle/idle.component').then((m) => m.IdleComponent),
  },
  {
    path: 'idle/farm',
    title: 'titles.farm',
    loadComponent: () => import('./Idle/Farm/farm.component').then((m) => m.FarmComponent),
  },
  {
    path: 'idle/mine',
    title: 'titles.mine',
    loadComponent: () => import('./Idle/Mine/mine.component').then((m) => m.MineComponent),
  },
  {
    path: 'idle/daycare',
    title: 'titles.daycare',
    loadComponent: () => import('./Idle/Daycare/daycare.component').then((m) => m.DaycareComponent),
  },
  {
    path: 'training',
    title: 'titles.training',
    canDeactivate: [canLeaveGuard],
    loadComponent: () => import('./Training/training.component').then((m) => m.TrainingComponent),
  },
  {
    path: 'battle',
    title: 'titles.battle',
    canDeactivate: [canLeaveGuard],
    loadComponent: () => import('./Battle/battle.component').then((m) => m.BattleComponent),
  },
  {
    path: 'battles',
    title: 'titles.battles',
    loadComponent: () => import('./Battles/battles.component').then((m) => m.BattlesComponent),
  },
  {
    path: 'battles/wild',
    title: 'titles.tallGrass',
    data: { mode: 'wild' },
    loadComponent: () =>
      import('./BattleZones/battle-zones.component').then((m) => m.BattleZonesComponent),
  },
  {
    path: 'battles/trainers',
    title: 'titles.trainers',
    data: { mode: 'trainers' },
    loadComponent: () =>
      import('./BattleZones/battle-zones.component').then((m) => m.BattleZonesComponent),
  },
  {
    path: 'battles/tournament',
    title: 'titles.tournament',
    loadComponent: () =>
      import('./Tournament/tournament.component').then((m) => m.TournamentComponent),
  },
  {
    path: 'battles/tournament/team',
    title: 'titles.tournament',
    loadComponent: () =>
      import('./Tournament/tournament-team.component').then((m) => m.TournamentTeamComponent),
  },
  {
    path: 'battles/tournament/bracket',
    title: 'titles.tournament',
    loadComponent: () => import('./Tournament/bracket.component').then((m) => m.BracketComponent),
  },
  {
    path: 'leaders',
    title: 'titles.leaders',
    loadComponent: () => import('./Leaders/leaders.component').then((m) => m.LeadersComponent),
  },
  {
    path: 'leaders/league',
    title: 'titles.league',
    loadComponent: () => import('./Leaders/league.component').then((m) => m.LeagueComponent),
  },
  {
    path: 'leaders/league/team',
    title: 'titles.chooseTeam',
    loadComponent: () =>
      import('./Leaders/league-team.component').then((m) => m.LeagueTeamComponent),
  },
  {
    path: 'leaders/challenge/team',
    title: 'titles.chooseTeam',
    data: { weekly: true },
    loadComponent: () =>
      import('./Leaders/leader-team.component').then((m) => m.LeaderTeamComponent),
  },
  {
    path: 'leaders/:leader/team',
    title: 'titles.chooseTeam',
    loadComponent: () =>
      import('./Leaders/leader-team.component').then((m) => m.LeaderTeamComponent),
  },
  {
    path: 'shop',
    title: 'titles.shop',
    loadComponent: () => import('./Shop/shop.component').then((m) => m.ShopComponent),
  },
  {
    path: 'shop/tokens',
    title: 'titles.shinyShop',
    canActivate: [shinyShopGuard],
    loadComponent: () =>
      import('./ShinyShop/shiny-shop.component').then((m) => m.ShinyShopComponent),
  },
  {
    path: 'shop/tokens/earn',
    title: 'titles.shinyEarn',
    canActivate: [shinyShopGuard],
    loadComponent: () =>
      import('./ShinyShop/earn-tokens.component').then((m) => m.EarnTokensComponent),
  },
  {
    path: 'workshop',
    title: 'titles.workshop',
    loadComponent: () => import('./Workshop/workshop.component').then((m) => m.WorkshopComponent),
  },
  {
    path: 'bag',
    title: 'titles.bag',
    loadComponent: () => import('./Mochila/bag.component').then((m) => m.BagComponent),
  },
  {
    path: 'settings',
    title: 'titles.settings',
    loadComponent: () => import('./Settings/settings.component').then((m) => m.SettingsComponent),
  },
  {
    // Only for ADMIN and TESTER, and rendered in the browser: the server never has a session
    path: 'admin',
    canMatch: [adminGuard],
    loadChildren: () => import('./Admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  { path: '**', redirectTo: '' },
]);
