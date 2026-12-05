import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot } from '@angular/router';
import { storeSession } from '../testing/session';
import { authGuard, guestGuard } from './auth.guards';

describe('auth guards', () => {
  afterEach(() => localStorage.clear());

  function decide(loggedIn: boolean, platform = 'browser') {
    storeSession(loggedIn ? undefined : null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: platform }],
    });
    const run = (guard: typeof authGuard) =>
      String(
        TestBed.runInInjectionContext(() =>
          guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
        ),
      );
    return { auth: run(authGuard), guest: run(guestGuard) };
  }

  it('sends guests to the login page and users to the main menu', () => {
    expect({ guest: decide(false) }).toMatchSnapshot();
  });

  it('lets logged in users reach their pages', () => {
    expect({ user: decide(true) }).toMatchSnapshot();
  });

  it('lets every page be prerendered on the server', () => {
    expect(decide(true, 'server')).toEqual({ auth: 'true', guest: 'true' });
  });
});
