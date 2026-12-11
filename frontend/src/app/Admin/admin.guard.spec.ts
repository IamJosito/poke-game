import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { ASH_SESSION, OAK_ADMIN_SESSION, storeSession } from '../testing/session';
import { adminGuard } from './admin.guard';

describe('adminGuard', () => {
  afterEach(() => localStorage.clear());

  function check(session: Parameters<typeof storeSession>[0]) {
    storeSession(session);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    return TestBed.runInInjectionContext(() => adminGuard({}, []));
  }

  it('lets an admin in', () => {
    expect(check(OAK_ADMIN_SESSION)).toBe(true);
  });

  it.each([
    ['a session stored before roles existed', ASH_SESSION],
    ['a tester', { ...ASH_SESSION, user: { ...ASH_SESSION.user, role: 'TESTER' as const } }],
    ['a guest', null],
  ])('sends %s to the main menu', (_, session) => {
    const result = check(session);

    expect(result).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/');
  });
});
