import { TestBed } from '@angular/core/testing';
import { provideRouter, Route, Router, UrlSegment } from '@angular/router';
import { storeSession } from '../../testing/session';
import { reputationGuard } from './reputation.guard';

describe('reputationGuard', () => {
  afterEach(() => localStorage.clear());

  const run = () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    return TestBed.runInInjectionContext(() => reputationGuard({} as Route, [] as UrlSegment[]));
  };

  it('lets an account in', () => {
    storeSession();

    expect(run()).toBe(true);
  });

  it('sends a visitor to the main menu', () => {
    storeSession(null);

    const result = run();

    expect(TestBed.inject(Router).serializeUrl(result as never)).toBe('/');
  });
});
