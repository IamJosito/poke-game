import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Capture } from '../models/capture.model';
import { CAPTURES_URL } from '../services/capture.service';
import { SessionStorageService } from '../services/session-storage.service';
import { ASH_SESSION, storeSession } from '../testing/session';
import { CaptureStore } from './capture.store';

describe('CaptureStore', () => {
  afterEach(() => localStorage.clear());

  function setup(platform = 'browser', loggedIn = true) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: platform },
      ],
    });
    const store = TestBed.inject(CaptureStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();

    const settle = () => TestBed.inject(ApplicationRef).whenStable();
    const state = () => ({
      capturedIds: [...store.capturedIds()],
      counts: Object.fromEntries(store.capturedCounts()),
      savingIds: store.savingIds(),
      loadError: store.loadError(),
      saveError: store.saveError(),
      releasingIds: store.releasingIds(),
      releaseError: store.releaseError(),
    });

    const session = TestBed.inject(SessionStorageService);

    return { store, http, settle, state, session };
  }

  /** One copy of each, as the API lists them */
  const owned = (...ids: number[]) => ({
    captures: ids.map((pokemonId) => ({ pokemonId, quantity: 1 })),
  });

  async function setupLoaded(list: { captures: Capture[] } = owned()) {
    const context = setup();
    const request = context.http.expectOne(CAPTURES_URL);
    expect(request.request.headers.get('Authorization')).toBe('Bearer ash-token');
    request.flush(list);
    await context.settle();
    return context;
  }

  it('captures a pokemon once the API has saved it', async () => {
    const { store, http, state } = await setupLoaded(owned(1));

    const capture = store.capture(25);
    store.capture(25);
    const another = store.capture(1);
    expect(state()).toMatchSnapshot('saving');

    const request = http.expectOne(`${CAPTURES_URL}/25`);
    expect(request.request.method).toBe('PUT');
    request.flush({ pokemonId: 25, quantity: 1 }, { status: 201, statusText: 'Created' });
    await capture;
    http.expectOne(`${CAPTURES_URL}/1`).flush({ pokemonId: 1, quantity: 2 });
    await another;

    expect(state()).toMatchSnapshot('saved');
    http.verify();
  });

  it('keeps several copies of a pokemon and releases them one at a time', async () => {
    const { store, http, state } = await setupLoaded({
      captures: [{ pokemonId: 25, quantity: 2 }],
    });

    const capture = store.capture(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush({ pokemonId: 25, quantity: 3 });
    expect(await capture).toBe(true);
    expect(state()).toMatchSnapshot('three copies');

    const release = store.release(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush({ pokemonId: 25, quantity: 2 });
    await release;
    expect(state()).toMatchSnapshot('two copies');
    http.verify();
  });

  it('does not ask for a second copy of a legendary Pokémon', async () => {
    const { store, http, state } = await setupLoaded(owned(150));

    expect(await store.capture(150)).toBe(false);
    http.expectNone(`${CAPTURES_URL}/150`);

    const capture = store.capture(151);
    http.expectOne(`${CAPTURES_URL}/151`).flush({ pokemonId: 151, quantity: 1 });
    expect(await capture).toBe(true);
    expect(state()).toMatchSnapshot();
  });

  it('keeps the pokemon uncaptured when saving fails', async () => {
    const { store, http, state } = await setupLoaded();

    const capture = store.capture(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush('boom', { status: 500, statusText: 'Error' });
    await capture;

    expect(state()).toMatchSnapshot();
    http.verify();
  });

  it('releases a pokemon once the API has deleted it, and can capture it again', async () => {
    const { store, http, state } = await setupLoaded(owned(1, 25));

    const release = store.release(25);
    store.release(25);
    store.release(4);
    expect(state()).toMatchSnapshot('releasing');

    const request = http.expectOne(`${CAPTURES_URL}/25`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ pokemonId: 25, quantity: 0 });
    await release;
    expect(state()).toMatchSnapshot('released');

    const capture = store.capture(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush({ pokemonId: 25, quantity: 1 });
    await capture;
    expect([...store.capturedIds()]).toEqual([1, 25]);
    http.verify();
  });

  it('keeps the pokemon captured when releasing fails', async () => {
    const { store, http, state } = await setupLoaded(owned(25));

    const release = store.release(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush('boom', { status: 500, statusText: 'Error' });
    await release;

    expect(state()).toMatchSnapshot();
    http.verify();
  });

  it('ignores a release that finishes after the session changed', async () => {
    const { store, http, settle, session } = await setupLoaded(owned(25));

    const release = store.release(25);
    session.clear();
    await settle();
    http.expectOne(`${CAPTURES_URL}/25`).flush({ pokemonId: 25, quantity: 0 });
    await release;

    expect(store.confirmedCounts()).toEqual({});
  });

  it('exposes a load error and recovers on reload', async () => {
    const { store, http, settle, state } = setup();
    http.expectOne(CAPTURES_URL).flush('boom', { status: 500, statusText: 'Error' });
    await settle();
    expect(state()).toMatchSnapshot();

    store.reload();
    TestBed.tick();
    http.expectOne(CAPTURES_URL).flush(owned(4));
    await settle();

    expect(store.loadError()).toBeNull();
    expect([...store.capturedIds()]).toEqual([4]);
    http.verify();
  });

  it('does not request captures on the server', () => {
    const { http } = setup('server');

    http.expectNone(CAPTURES_URL);
  });

  it('does not request or save captures without a session', async () => {
    const { store, http } = setup('browser', false);

    await store.capture(25);
    await store.release(25);

    http.expectNone(CAPTURES_URL);
    http.expectNone(`${CAPTURES_URL}/25`);
  });

  it('loads the captures of each new session and forgets the previous ones', async () => {
    const { store, http, settle, session, state } = await setupLoaded(owned(1));
    const capture = store.capture(25);
    http.expectOne(`${CAPTURES_URL}/25`).flush({ pokemonId: 25, quantity: 1 });
    await capture;

    session.clear();
    await settle();
    expect(state()).toMatchSnapshot('logged out');

    session.save({ token: 'misty-token', user: { id: 2, username: 'misty' } });
    TestBed.tick();
    const request = http.expectOne(CAPTURES_URL);
    expect(request.request.headers.get('Authorization')).toBe('Bearer misty-token');
    request.flush(owned(120));
    await settle();

    expect(state()).toMatchSnapshot('new session');
    http.verify();
  });

  it('ignores a save that finishes after the session changed', async () => {
    const { store, http, settle, session } = await setupLoaded();

    const capture = store.capture(25);
    session.clear();
    await settle();
    http.expectOne(`${CAPTURES_URL}/25`).flush({ pokemonId: 25, quantity: 1 });
    await capture;

    expect(store.confirmedCounts()).toEqual({});
  });
});
