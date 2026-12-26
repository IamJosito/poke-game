import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { COPIES_URL } from '../services/capture.service';
import { SessionStorageService } from '../services/session-storage.service';
import { CaptureStore } from '../store/capture.store';
import { copyOf } from '../testing/captures';
import { ASH_SESSION, storeSession } from '../testing/session';
import { visitorCaptureGuard } from './visitor-capture.guard';

describe('visitorCaptureGuard', () => {
  afterEach(() => localStorage.clear());

  function open(loggedIn = true) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'minigames', canActivate: [visitorCaptureGuard], children: [] },
          { path: 'battles', children: [] },
        ]),
      ],
    });
    const router = TestBed.inject(Router);
    const http = TestBed.inject(HttpTestingController);
    const opened = router.navigateByUrl('/minigames');
    /** The request for the copies, once it is made */
    const copies = () =>
      vi.waitFor(() => {
        TestBed.tick();
        return http.expectOne(COPIES_URL);
      });
    const answer = (list: ReturnType<typeof copyOf>[]) => ({ copies: list, boxSize: 30, boxes: 8 });
    return { router, opened, copies, answer };
  }

  it('lets a visitor catch with the minigames', async () => {
    const { router, opened } = open(false);
    await opened;
    expect(router.url).toBe('/minigames');
  });

  it('lets an account with no Pokémon catch its first one', async () => {
    const { router, opened, copies, answer } = open();
    (await copies()).flush(answer([]));
    await opened;
    expect(router.url).toBe('/minigames');
  });

  it('takes an account with a Pokémon in the Boxes to the battles', async () => {
    const { router, opened, copies, answer } = open();
    (await copies()).flush(answer([copyOf({ teamSlot: null })]));
    await opened;
    expect(router.url).toBe('/battles');
  });

  it('decides nothing until the copies are known', async () => {
    const { router, opened, copies, answer } = open();
    const request = await copies();
    const settled = vi.fn();
    void opened.then(settled);
    await new Promise((resolve) => setTimeout(resolve, 20));
    TestBed.tick();
    expect(settled).not.toHaveBeenCalled();
    expect(router.url).toBe('/');

    request.flush(answer([]));
    await opened;
    expect(router.url).toBe('/minigames');
  });

  it('goes to the battles when the copies cannot be loaded', async () => {
    const { router, opened, copies } = open();
    (await copies()).flush('boom', { status: 500, statusText: 'Error' });
    await opened;
    expect(router.url).toBe('/battles');
  });

  it('asks for the copies of whoever has just logged in', async () => {
    const { router, opened, copies, answer } = open(false);
    await opened;
    await router.navigateByUrl('/battles');
    // The store is there before the session, and forgets what was asked for when it changes
    TestBed.inject(CaptureStore);
    TestBed.tick();
    TestBed.inject(SessionStorageService).save(ASH_SESSION);
    const again = router.navigateByUrl('/minigames');
    (await copies()).flush(answer([]));
    await again;
    expect(router.url).toBe('/minigames');
  });
});
