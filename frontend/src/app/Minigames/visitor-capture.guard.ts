import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStorageService } from '../services/session-storage.service';

/** Without an account Pokémon are caught with the minigames; with one, in the battles */
export const visitorCaptureGuard: CanActivateFn = () =>
  inject(SessionStorageService).token() === null || inject(Router).parseUrl('/battles');
