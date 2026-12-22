import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStorageService } from '../services/session-storage.service';

/** Logging in or signing up is for who has no account yet: whoever is in goes to the main menu */
export const guestOnlyGuard: CanActivateFn = () =>
  inject(SessionStorageService).token() === null || inject(Router).parseUrl('/');
