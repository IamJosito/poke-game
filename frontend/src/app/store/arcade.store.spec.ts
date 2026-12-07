import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { WildEncounter } from '../Minigames/wild-encounter';
import { Ranking } from '../models/arcade.model';
import { ARCADE_URL } from '../services/arcade.service';
import { GuestProgressService } from '../services/guest-progress.service';
import { GUEST_WALLET_URL } from '../services/wallet.service';
import { SessionStorageService } from '../services/session-storage.service';
import { storeSession } from '../testing/session';
import { ArcadeStore } from './arcade.store';

const RANKING: Ranking = {
  top: [
    {
      rank: 1,
      username: 'ash',
      trainerSprite: 'red',
      cardStyle: null,
      captures: 2,
      bestStreak: 2,
    },
  ],
  me: null,
};

describe('ArcadeStore', () => {
  afterEach(() => localStorage.clear());

  function setup({ session = true, platform = 'browser' } = {}) {
    storeSession(session ? undefined : null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        WildEncounter,
        { provide: PLATFORM_ID, useValue: platform },
      ],
    });
    const store = TestBed.inject(ArcadeStore);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const state = () => ({
      ranking: store.ranking(),
      loading: store.loading(),
      error: store.error(),
    });
    return { store, http, state };
  }

  it('loads the ranking of the logged in user', async () => {
    const { store, http, state } = setup();

    const loading = store.load();
    expect(state().loading).toBe(true);
    http.expectOne(`${ARCADE_URL}/ranking`).flush(RANKING);
    await loading;

    expect(state()).toMatchSnapshot();
  });

  it('keeps the last ranking and says so when it cannot load the next one', async () => {
    const { store, http, state } = setup();
    const first = store.load();
    http.expectOne(`${ARCADE_URL}/ranking`).flush(RANKING);
    await first;

    const second = store.load();
    http.expectOne(`${ARCADE_URL}/ranking`).flush('boom', { status: 500, statusText: 'Error' });
    await second;

    expect(state()).toMatchSnapshot();
  });

  it('does not ask twice at the same time', async () => {
    const { store, http } = setup();

    const first = store.load();
    void store.load();
    http.expectOne(`${ARCADE_URL}/ranking`).flush(RANKING);
    await first;

    http.verify();
  });

  it('asks for nothing on the server', async () => {
    const { store, http } = setup({ platform: 'server' });

    await store.load();
    await store.registerCapture();
    await store.registerEscape();

    http.verify();
  });

  it('has a guest paid for the captures they counted when the game ends, without a ranking', async () => {
    const { store, http } = setup({ session: false });

    await store.load();
    await store.finishGame();
    await store.registerCapture();
    await store.registerCapture();
    const escape = store.registerEscape();
    const pay = http.expectOne(`${GUEST_WALLET_URL}/arcade`);
    expect(pay.request.body).toEqual({ captures: 2 });
    pay.flush({
      earned: { pokedollars: 100, shinyTokens: 0, firstCaptureBonus: 0 },
      wallet: { pokedollars: 100, shinyTokens: 0 },
      token: 'signed',
    });
    await escape;
    // Nothing caught since: nothing to pay
    await store.registerEscape();

    expect(TestBed.inject(GuestProgressService).wallet()).toEqual({
      pokedollars: 100,
      shinyTokens: 0,
      token: 'signed',
    });
    http.verify();
  });

  it('pays the game of an account when it is left, only when something was caught', async () => {
    const { store, http } = setup();

    await store.finishGame();
    const capture = store.registerCapture();
    http
      .expectOne({ method: 'POST', url: `${ARCADE_URL}/captures` })
      .flush({ captures: 1, streak: 1, bestStreak: 1 });
    await capture;
    const finish = store.finishGame();
    http.expectOne({ method: 'POST', url: `${ARCADE_URL}/finish` }).flush({
      score: { captures: 1, streak: 1, bestStreak: 1 },
      earned: { pokedollars: 50, shinyTokens: 0, firstCaptureBonus: 0 },
      wallet: { pokedollars: 50, shinyTokens: 0 },
    });
    await finish;
    // A failed answer leaves the captures to the server, for the next game
    const again = store.registerCapture();
    http.expectOne(`${ARCADE_URL}/captures`).flush({ captures: 2, streak: 2, bestStreak: 2 });
    await again;
    const failed = store.finishGame();
    http.expectOne(`${ARCADE_URL}/finish`).flush('boom', { status: 500, statusText: 'Error' });
    await failed;

    expect(store.gameCaptures()).toBe(0);
    http.verify();
  });

  it('forgets the ranking when the session changes', async () => {
    const { store, http, state } = setup();
    const loading = store.load();
    http.expectOne(`${ARCADE_URL}/ranking`).flush(RANKING);
    await loading;

    TestBed.inject(SessionStorageService).clear();
    TestBed.tick();

    expect(state().ranking).toBeNull();
  });

  it('registers captures and escapes without ever failing the game', async () => {
    const { store, http } = setup();

    const capture = store.registerCapture();
    http
      .expectOne({ method: 'POST', url: `${ARCADE_URL}/captures` })
      .flush('boom', { status: 500, statusText: 'Error' });
    const escape = store.registerEscape();
    http
      .expectOne({ method: 'POST', url: `${ARCADE_URL}/escapes` })
      .flush({ captures: 0, streak: 0, bestStreak: 0 });

    await expect(Promise.all([capture, escape])).resolves.toEqual([undefined, undefined]);
  });

  it('does not tell the server about escapes of the story mode', () => {
    const { http } = setup();

    TestBed.inject(WildEncounter).escape();

    http.expectNone(`${ARCADE_URL}/escapes`);
  });
});
