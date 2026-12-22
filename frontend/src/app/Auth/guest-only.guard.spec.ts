import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { storeSession } from '../testing/session';
import { guestOnlyGuard } from './guest-only.guard';

describe('guestOnlyGuard', () => {
  afterEach(() => localStorage.clear());

  const run = () =>
    TestBed.runInInjectionContext(() =>
      guestOnlyGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );

  it('lets a visitor in', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });

    expect(run()).toBe(true);
  });

  it('sends whoever has an account to the main menu', () => {
    storeSession();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });

    expect(run()).toEqual(TestBed.inject(Router).parseUrl('/'));
  });
});
