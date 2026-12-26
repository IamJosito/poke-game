import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { storeSession } from '../testing/session';
import { visitorCaptureGuard } from './visitor-capture.guard';

describe('visitorCaptureGuard', () => {
  afterEach(() => localStorage.clear());

  async function open(): Promise<string> {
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
    return router.url;
  }

  it('lets a visitor catch with the minigames', async () => {
    storeSession(null);
    expect(await open()).toBe('/minigames');
  });

  it('takes a trainer with an account to the battles', async () => {
    storeSession();
    expect(await open()).toBe('/battles');
  });
});
