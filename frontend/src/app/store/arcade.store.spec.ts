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
import { Earnings } from '../models/wallet.model';
import { storeSession } from '../testing/session';
import { ArcadeStore } from './arcade.store';
import { ReputationStore } from './reputation.store';
import { WalletStore } from './wallet.store';

const RANKING_URL = `${ARCADE_URL}/ranking?game=circle`;

const END = {
  score: { captures: 0, streak: 0, bestStreak: 0 },
  wallet: { pokedollars: 0, shinyTokens: 0 },
  captures: 1,
  earned: 50,
  cap: 500,
  position: 3,
  personalBest: 1,
  newRecord: true,
};

const RANKING: Ranking = {
  entries: [
    {
      position: 1,
      username: 'ash',
      trainerSprite: 'red',
      cardStyle: null,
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
    http.expectOne(RANKING_URL).flush(RANKING);
    await loading;

    expect(state()).toMatchSnapshot();
  });

  it('keeps the last ranking and says so when it cannot load the next one', async () => {
    const { store, http, state } = setup();
    const first = store.load();
    http.expectOne(RANKING_URL).flush(RANKING);
    await first;

    const second = store.load();
    http.expectOne(RANKING_URL).flush('boom', { status: 500, statusText: 'Error' });
    await second;

    expect(state()).toMatchSnapshot();
  });

  it('does not ask twice at the same time', async () => {
    const { store, http } = setup();

    const first = store.load();
    void store.load();
    http.expectOne(RANKING_URL).flush(RANKING);
    await first;

    http.verify();
  });

  it('asks for nothing on the server', async () => {
    const { store, http } = setup({ platform: 'server' });

    await store.load();
    await store.registerCapture(25);
    await store.registerEscape();

    http.verify();
  });

  it('pays each capture of a guest at once, counting the game again after an escape', async () => {
    const { store, http } = setup({ session: false });
    const capture = async (nth: number, token: string | null, total: number) => {
      const done = store.registerCapture(25);
      const pay = http.expectOne(`${GUEST_WALLET_URL}/arcade`);
      expect(pay.request.body).toEqual({ captures: nth, ...(token ? { token } : {}) });
      pay.flush({
        earned: { pokedollars: 50, shinyTokens: 0, firstCaptureBonus: 0, arcade: true },
        wallet: { pokedollars: total, shinyTokens: 0 },
        token: 'signed',
      });
      await done;
    };

    await store.load();
    await store.finishGame();
    await capture(1, null, 50);
    await capture(2, 'signed', 100);
    expect(store.gameCaptures()).toBe(2);
    // The server is not told about the escape of a guest, but the next game starts from one
    await store.registerEscape();
    await capture(1, 'signed', 150);

    expect(TestBed.inject(GuestProgressService).wallet()).toEqual({
      pokedollars: 150,
      shinyTokens: 0,
      token: 'signed',
    });
    http.verify();
  });

  it('keeps the answer of a minigame no longer picked under its own name', async () => {
    const { store, http } = setup();

    const circle = store.load();
    const memory = store.showRanking('memory');
    http.expectOne(RANKING_URL).flush('boom', { status: 500, statusText: 'Error' });
    await circle;
    expect(store.error()).toBeNull();
    expect(store.loading()).toBe(true);

    http.expectOne(`${ARCADE_URL}/ranking?game=memory`).flush(RANKING);
    await memory;
    expect(store.ranking()).toEqual(RANKING);
  });

  it('sends a capture only once its game has started', async () => {
    const { store, http } = setup();

    const start = store.startGame('reflex');
    const capture = store.registerCapture(25);
    const request = http.expectOne(`${ARCADE_URL}/games`);
    expect(request.request.body).toEqual({ game: 'reflex' });
    http.expectNone(`${ARCADE_URL}/captures`);
    request.flush({ score: END.score, nextReward: 50, personalBest: 6, newRecord: false });
    await start;
    expect(store.personalBest()).toBe(6);
    await new Promise((done) => setTimeout(done));
    http.expectOne(`${ARCADE_URL}/captures`).flush('boom', { status: 500, statusText: 'Error' });
    await capture;
    expect(store.rankingGame()).toBe('reflex');
  });

  it('sums up the game with what this browser knows when the server cannot', async () => {
    const { store, http } = setup();

    const escape = store.registerEscape();
    http.expectOne(`${ARCADE_URL}/escapes`).flush('boom', { status: 500, statusText: 'Error' });
    await escape;

    expect(store.summary()).toEqual({
      captures: 0,
      earned: 0,
      cap: 500,
      position: null,
      personalBest: null,
      newRecord: false,
    });
  });

  it('pays each capture of an account at once and ends the game when it is left', async () => {
    const { store, http } = setup();
    const wallet = TestBed.inject(WalletStore);
    const earned: Earnings[] = [];
    wallet.earned.subscribe((each) => earned.push(each));

    await store.finishGame();
    const capture = store.registerCapture(25);
    const request = http.expectOne({ method: 'POST', url: `${ARCADE_URL}/captures` });
    expect(request.request.body).toEqual({ pokemonId: 25 });
    request.flush({
      reputationGained: 10,
      reputation: { level: 1, points: 10, next: 100, locked: false, saved: 0 },
      score: { captures: 1, streak: 1, bestStreak: 1 },
      earned: { pokedollars: 50, shinyTokens: 0, firstCaptureBonus: 0, arcade: true },
      wallet: { pokedollars: 50, shinyTokens: 0 },
    });
    await capture;
    expect(wallet.wallet()).toEqual({ pokedollars: 50, shinyTokens: 0 });
    expect(earned).toEqual([
      { pokedollars: 50, shinyTokens: 0, firstCaptureBonus: 0, arcade: true },
    ]);
    expect(TestBed.inject(ReputationStore).reputation()?.points).toBe(10);
    expect(store.gameCaptures()).toBe(1);

    const finish = store.finishGame();
    http.expectOne({ method: 'POST', url: `${ARCADE_URL}/finish` }).flush({
      ...END,
      wallet: { pokedollars: 50, shinyTokens: 0 },
    });
    await finish;
    // A failed answer changes nothing: the game ends all the same
    const again = store.registerCapture(25);
    http.expectOne(`${ARCADE_URL}/captures`).flush('boom', { status: 500, statusText: 'Error' });
    await again;
    const failed = store.finishGame();
    http.expectOne(`${ARCADE_URL}/finish`).flush('boom', { status: 500, statusText: 'Error' });
    await failed;

    expect(store.gameCaptures()).toBe(0);
    expect(earned).toHaveLength(1);
    http.verify();
  });

  it('forgets the ranking when the session changes', async () => {
    const { store, http, state } = setup();
    const loading = store.load();
    http.expectOne(RANKING_URL).flush(RANKING);
    await loading;

    TestBed.inject(SessionStorageService).clear();
    TestBed.tick();

    expect(state().ranking).toBeNull();
  });

  it('registers captures and escapes without ever failing the game', async () => {
    const { store, http } = setup();

    const capture = store.registerCapture(25);
    http
      .expectOne({ method: 'POST', url: `${ARCADE_URL}/captures` })
      .flush('boom', { status: 500, statusText: 'Error' });
    const escape = store.registerEscape();
    await new Promise((done) => setTimeout(done));
    http.expectOne({ method: 'POST', url: `${ARCADE_URL}/escapes` }).flush(END);

    await expect(Promise.all([capture, escape])).resolves.toEqual([undefined, undefined]);
  });

  it('does not tell the server about escapes of the story mode', () => {
    const { http } = setup();

    TestBed.inject(WildEncounter).escape();

    http.expectNone(`${ARCADE_URL}/escapes`);
  });
});
