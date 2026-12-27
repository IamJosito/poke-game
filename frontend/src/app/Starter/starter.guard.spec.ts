import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { routes } from '../app.routes';
import { ONGOING_KEY } from '../Battle/ongoing-battle';
import { SessionStorageService } from '../services/session-storage.service';
import { STARTER_URL } from '../services/starter.service';
import { needsStarter, STARTER_WAIT_MS, StarterStore } from '../store/starter.store';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { starterChoice } from '../testing/starter';
import { starterGuard, starterPageGuard, withStarter } from './starter.guard';

@Component({ template: '' })
class PageComponent {}

const page = { loadComponent: () => PageComponent };
const ongoing = (battle: object) => sessionStorage.setItem(ONGOING_KEY, JSON.stringify(battle));

describe('the guards of the starter', () => {
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.useRealTimers();
  });

  function setup(loggedIn = true) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'starter', canActivate: [starterPageGuard], ...page },
          ...withStarter(['', 'box', 'settings', 'battle'].map((path) => ({ path, ...page }))),
        ]),
      ],
    });
    const router = TestBed.inject(Router);
    const http = TestBed.inject(HttpTestingController);
    const go = async (url: string) => {
      const opened = router.navigateByUrl(url);
      await settle();
      return { opened };
    };
    const asked = () => vi.waitFor(() => http.expectOne(STARTER_URL));
    const answer = async (chosen: boolean) => (await asked()).flush(starterChoice(chosen));
    return { router, http, go, asked, answer };
  }

  it('lead any page of the game to the stage until the starter is chosen, asking once', async () => {
    const { router, http, go, answer } = setup();
    const { opened } = await go('/box');
    expect(router.url).toBe('/');
    await answer(false);
    await opened;
    expect(router.url).toBe('/starter');

    for (const url of ['/', '/box', '/battle?mode=wild']) {
      await (
        await go(url)
      ).opened;
      expect(router.url).toBe('/starter');
    }
    http.expectNone(STARTER_URL);
  });

  it('leave the settings open, also before anything is known', async () => {
    const { router, http, go } = setup();
    await (
      await go('/settings')
    ).opened;
    expect(router.url).toBe('/settings');
    http.expectNone(STARTER_URL);
  });

  it('let an account with its starter through, and never back to the stage', async () => {
    const { router, go, answer } = setup();
    const { opened } = await go('/starter');
    await answer(true);
    await opened;
    expect(router.url).toBe('/');
    await (
      await go('/box')
    ).opened;
    expect(router.url).toBe('/box');
  });

  it('ask a visitor for nothing, who has no stage either', async () => {
    const { router, http, go } = setup(false);
    await (
      await go('/box')
    ).opened;
    expect(router.url).toBe('/box');
    await (
      await go('/starter')
    ).opened;
    expect(router.url).toBe('/');
    http.expectNone(STARTER_URL);
  });

  it('open the page when it cannot be known, and ask again with the next one', async () => {
    const { router, go, asked, answer } = setup();
    const { opened } = await go('/box');
    (await asked()).flush('boom', { status: 500, statusText: 'Error' });
    await opened;
    expect(router.url).toBe('/box');

    const next = await go('/');
    await answer(false);
    await next.opened;
    expect(router.url).toBe('/starter');
  });

  it('do not wait for ever, and lead to the stage when a late answer comes', async () => {
    vi.useFakeTimers();
    const { router, answer } = setup();
    const opened = router.navigateByUrl('/box');
    await vi.advanceTimersByTimeAsync(STARTER_WAIT_MS);
    await opened;
    expect(router.url).toBe('/box');

    await answer(false);
    await vi.advanceTimersByTimeAsync(0);
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(0);
    expect(router.url).toBe('/starter');
  });

  it('ask again for another account', async () => {
    const { router, go, answer } = setup();
    const { opened } = await go('/box');
    await answer(true);
    await opened;
    TestBed.inject(SessionStorageService).save({
      token: 'brock-token',
      user: { id: 2, username: 'brock' },
    });
    const next = await go('/');
    await answer(false);
    await next.opened;
    expect(router.url).toBe('/starter');
  });

  it('let a battle left halfway go on, and no other one', async () => {
    ongoing({ mode: 'wild', zone: 'costa', gained: 0 });
    expect(needsStarter('/battle?mode=wild&zone=costa')).toBe(false);
    expect(needsStarter('/battle?mode=wild')).toBe(true);
    expect(needsStarter('/battle?mode=story&zone=costa')).toBe(true);
    ongoing({ mode: 'arcade', gained: 0 });
    expect(needsStarter('/battle?mode=arcade&zone=costa')).toBe(false);
    expect(needsStarter('/battles')).toBe(true);
    sessionStorage.clear();
    expect(needsStarter('/battle?mode=arcade')).toBe(true);
  });

  it('know which pages are open without a starter', () => {
    const open = ['/starter', '/settings', '/admin/users', '/login/forgot', '/register'];
    expect(open.filter(needsStarter)).toEqual([]);
    const closed = ['/', '/settingsx', '/pokedex/1', '/shop?section=card', '/friends/teams'];
    expect(closed.filter(needsStarter)).toEqual(closed);
  });

  it('are before every page of the app', () => {
    const left = routes.filter(({ canActivate }) => canActivate?.[0] !== starterGuard);
    expect(left.map(({ path }) => path)).toEqual(['admin', '**']);
  });

  it('ask again after a reset', async () => {
    const { router, go, answer } = setup();
    const { opened } = await go('/box');
    await answer(true);
    await opened;
    const refreshed = TestBed.inject(StarterStore).refresh();
    await answer(false);
    await refreshed;
    TestBed.tick();
    await vi.waitFor(() => expect(router.url).toBe('/starter'));
  });
});
