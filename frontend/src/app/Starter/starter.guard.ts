import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { SessionStorageService } from '../services/session-storage.service';
import { needsStarter, STARTER_PAGE, StarterStore } from '../store/starter.store';

/** An account that has not chosen its starter goes to choose it, whatever page it opens */
export const starterGuard: CanActivateFn = (_route, { url }) => {
  if (inject(SessionStorageService).token() === null || !needsStarter(url)) {
    return true;
  }
  const store = inject(StarterStore);
  const stage = inject(Router).parseUrl(STARTER_PAGE);
  // Known already, the page opens at once
  if (store.chosen() !== null) {
    return store.pending() ? stage : true;
  }
  return store.whenKnown().then((chosen) => (chosen === false ? stage : true));
};

/** The stage is only for who has a starter to choose: whoever else goes to the main menu */
export const starterPageGuard: CanActivateFn = async () => {
  const store = inject(StarterStore);
  const home = inject(Router).parseUrl('/');
  return (await store.whenKnown()) === false || home;
};

/** Puts `starterGuard` before each page of the game, so none is left out */
export function withStarter(pages: Routes): Routes {
  return pages.map((page) =>
    page.loadComponent
      ? { ...page, canActivate: [starterGuard, ...(page.canActivate ?? [])] }
      : page,
  );
}
