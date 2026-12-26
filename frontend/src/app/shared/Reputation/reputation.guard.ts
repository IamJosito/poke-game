import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { SessionStorageService } from '../../services/session-storage.service';

/** Only an account has a reputation, so a visitor goes to the main menu */
export const reputationGuard: CanMatchFn = () =>
  inject(SessionStorageService).token() !== null || inject(Router).parseUrl('/');
