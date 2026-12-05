import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStorageService } from '../services/session-storage.service';

/**
 * Pages are prerendered without a user, so the guards only decide in the browser, where
 * the session is known.
 */
function guard(allowWhenLoggedIn: boolean, redirectTo: string): CanActivateFn {
  return () => {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) {
      return true;
    }
    const loggedIn = inject(SessionStorageService).token() !== null;
    return loggedIn === allowWhenLoggedIn || inject(Router).parseUrl(redirectTo);
  };
}

/** Pages for logged in users: the rest go to the login page. */
export const authGuard = guard(true, '/login');

/** Login and sign up: logged in users go straight to the Pokédex. */
export const guestGuard = guard(false, '/pokedex');
