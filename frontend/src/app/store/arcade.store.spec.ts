import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { WildEncounter } from '../Minigames/wild-encounter';
import { Ranking } from '../models/arcade.model';
import { ARCADE_URL } from '../services/arcade.service';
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

  it('asks for nothing without a session or on the server', async () => {
    for (const options of [{ session: false }, { platform: 'server' }]) {
      const { store, http } = setup(options);

      await store.load();
      await store.registerCapture();
      await store.registerEscape();

      http.verify();
      TestBed.resetTestingModule();
    }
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
