import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ASH_SESSION, storeSession } from '../testing/session';
import { visitorCaptureGuard } from './visitor-capture.guard';

describe('visitorCaptureGuard', () => {
  afterEach(() => localStorage.clear());

  it.each([
    ['lets a visitor catch with the minigames', null, '/minigames'],
    ['takes an account to the battles', ASH_SESSION, '/battles'],
  ])('%s', async (_, session, url) => {
    storeSession(session);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'minigames', canActivate: [visitorCaptureGuard], children: [] },
          { path: 'battles', children: [] },
        ]),
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/minigames');
    expect(router.url).toBe(url);
  });
});
