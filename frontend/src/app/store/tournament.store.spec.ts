import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SessionStorageService } from '../services/session-storage.service';
import { TOURNAMENT_URL } from '../services/tournament.service';
import { ASH_SESSION, storeSession } from '../testing/session';
import { tournamentEndOf, tournamentOf, tournamentRunOf } from '../testing/tournament';
import { TournamentStore } from './tournament.store';

describe('TournamentStore', () => {
  afterEach(() => localStorage.clear());

  async function setup({
    loggedIn = true,
    loaded = true,
    played = null as number | null,
  } = {}) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const store = TestBed.inject(TournamentStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    if (loggedIn && loaded) {
      const loading = store.load();
      http
        .expectOne(TOURNAMENT_URL)
        .flush(tournamentOf(played === null ? null : tournamentRunOf(played)));
      await loading;
    }
    return { store, http };
  }

  it('asks for nothing without an account', async () => {
    const { store, http } = await setup({ loggedIn: false });
    await store.load();
    http.expectNone(TOURNAMENT_URL);
    expect(store.tournament()).toBeNull();
  });

  it('keeps what it knew when it cannot be asked for again', async () => {
    const { store, http } = await setup({ played: 1 });
    const loading = store.load();
    http.expectOne(TOURNAMENT_URL).flush('boom', { status: 500, statusText: 'Error' });
    await loading;
    expect(store.failed()).toBe(true);
    expect(store.run()!.round).toBe(2);
  });

  it('draws one, which is new to the bracket until it is seen', async () => {
    const { store, http } = await setup();
    const starting = store.start();
    http.expectOne({ method: 'POST', url: TOURNAMENT_URL }).flush(tournamentRunOf());
    expect(await starting).toBeNull();
    expect(store.run()!.round).toBe(1);
    expect(store.news()).toBe('draw');
    store.seen();
    expect(store.news()).toBeNull();
  });

  it('asks for the prizes when it draws one before knowing them', async () => {
    const { store, http } = await setup({ loaded: false });
    const starting = store.start();
    http.expectOne({ method: 'POST', url: TOURNAMENT_URL }).flush(tournamentRunOf());
    await vi.waitFor(() =>
      http.expectOne({ method: 'GET', url: TOURNAMENT_URL }).flush(tournamentOf(tournamentRunOf())),
    );
    expect(await starting).toBeNull();
    expect(store.run()!.round).toBe(1);
  });

  it('tells why one could not be drawn', async () => {
    const { store, http } = await setup();
    const closed = store.start();
    http
      .expectOne({ method: 'POST', url: TOURNAMENT_URL })
      .flush({ code: 'TOURNAMENT_CLOSED' }, { status: 409, statusText: 'No' });
    expect(await closed).toBe('TOURNAMENT_CLOSED');
    const failed = store.start();
    http.expectOne({ method: 'POST', url: TOURNAMENT_URL }).error(new ProgressEvent('error'));
    expect(await failed).toBe('');
  });

  it('goes on to the next round after a win, with who is out and the new rival', async () => {
    const { store } = await setup({ played: 0 });
    store.fighting();
    expect(store.run()!.battle).toBe(true);

    store.ended(tournamentEndOf(1));

    expect(store.run()).toEqual(tournamentRunOf(1));
    expect(store.news()).toBe(1);
  });

  it('is over after a defeat, which the next battle or tournament forgets', async () => {
    const { store } = await setup({ played: 2 });
    store.ended(tournamentEndOf(3, false));
    expect(store.run()).toBeNull();
    expect(store.loss()).toMatchObject({ round: 3, earned: 240 });
    store.fighting();
    expect(store.loss()).toBeNull();
  });

  it('is over once it is won', async () => {
    const { store } = await setup({ played: 3 });
    store.ended(tournamentEndOf(4));
    expect(store.run()).toBeNull();
    expect(store.loss()).toBeNull();
    expect(store.news()).toBeNull();
  });

  it('leaves it, and tells when the server could not be told', async () => {
    const { store, http } = await setup({ played: 1 });
    const failed = store.leave();
    http
      .expectOne({ method: 'DELETE', url: TOURNAMENT_URL })
      .flush('boom', { status: 500, statusText: 'Error' });
    expect(await failed).toBeNull();
    expect(store.run()).not.toBeNull();

    const leaving = store.leave();
    http.expectOne({ method: 'DELETE', url: TOURNAMENT_URL }).flush(tournamentEndOf(2, false));
    expect(await leaving).toMatchObject({ round: 2, earned: 100 });
    expect(store.run()).toBeNull();
  });

  it('asks again when it was already over', async () => {
    const { store, http } = await setup({ played: 1 });
    const leaving = store.leave();
    http
      .expectOne({ method: 'DELETE', url: TOURNAMENT_URL })
      .flush({ code: 'NO_TOURNAMENT' }, { status: 409, statusText: 'No' });
    await vi.waitFor(() =>
      http.expectOne({ method: 'GET', url: TOURNAMENT_URL }).flush(tournamentOf()),
    );
    expect(await leaving).toBeNull();
    expect(store.run()).toBeNull();
  });

  it('forgets it with another account', async () => {
    const { store } = await setup({ played: 1 });
    TestBed.inject(SessionStorageService).clear();
    TestBed.tick();
    expect(store.tournament()).toBeNull();
  });
});
