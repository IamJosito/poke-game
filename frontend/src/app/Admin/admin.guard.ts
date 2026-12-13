import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { Role, roleOf } from '../models/auth.model';
import { SessionStorageService } from '../services/session-storage.service';

const currentRole = (): Role => roleOf(inject(SessionStorageService).user());

/**
 * Only an ADMIN or a TESTER gets into the panel; anyone else goes to the main menu. The API checks
 * it too
 */
export const adminGuard: CanMatchFn = () =>
  currentRole() !== 'USER' || inject(Router).parseUrl('/');

/** The sections a TESTER does not have, which send them to the saved batches */
export const adminSectionGuard: CanMatchFn = () =>
  currentRole() === 'ADMIN' || inject(Router).parseUrl('/admin/sets');

/** Tells which of the two screens of the saved batches is shown */
export const adminOnlyMatch: CanMatchFn = () => currentRole() === 'ADMIN';

/** The first section of the panel for who is in */
export const adminHome = (): string => (currentRole() === 'ADMIN' ? 'users' : 'sets');
