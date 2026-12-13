import { TestBed } from '@angular/core/testing';
import { CanMatchFn, provideRouter, Router, UrlTree } from '@angular/router';
import { ASH_SESSION, OAK_ADMIN_SESSION, storeSession } from '../testing/session';
import { adminGuard, adminHome, adminOnlyMatch, adminSectionGuard } from './admin.guard';

describe('adminGuard', () => {
  const TESTER = { ...ASH_SESSION, user: { ...ASH_SESSION.user, role: 'TESTER' as const } };

  afterEach(() => localStorage.clear());

  function check(session: Parameters<typeof storeSession>[0], guard: CanMatchFn = adminGuard) {
    storeSession(session);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    return TestBed.runInInjectionContext(() => guard({}, []));
  }

  const url = (result: unknown) => TestBed.inject(Router).serializeUrl(result as UrlTree);

  it.each([
    ['an admin', OAK_ADMIN_SESSION],
    ['a tester', TESTER],
  ])('lets %s in', (_, session) => {
    expect(check(session)).toBe(true);
  });

  it.each([
    ['a session stored before roles existed', ASH_SESSION],
    ['a guest', null],
  ])('sends %s to the main menu', (_, session) => {
    const result = check(session);

    expect(result).toBeInstanceOf(UrlTree);
    expect(url(result)).toBe('/');
  });

  it('keeps a tester in the saved batches', () => {
    expect(url(check(TESTER, adminSectionGuard))).toBe('/admin/sets');
    expect(TestBed.runInInjectionContext(() => adminOnlyMatch({}, []))).toBe(false);
    expect(TestBed.runInInjectionContext(adminHome)).toBe('sets');
  });

  it('gives an admin every section', () => {
    expect(check(OAK_ADMIN_SESSION, adminSectionGuard)).toBe(true);
    expect(TestBed.runInInjectionContext(() => adminOnlyMatch({}, []))).toBe(true);
    expect(TestBed.runInInjectionContext(adminHome)).toBe('users');
  });
});
