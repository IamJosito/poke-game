import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { roleOf } from '../models/auth.model';
import { SessionStorageService } from '../services/session-storage.service';

/** Only an ADMIN gets into the panel; anyone else goes to the main menu. The API checks it too */
export const adminGuard: CanMatchFn = () =>
  roleOf(inject(SessionStorageService).user()) === 'ADMIN' || inject(Router).parseUrl('/');
