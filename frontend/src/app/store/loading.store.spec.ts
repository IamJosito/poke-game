import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CAPTURES_URL } from '../services/capture.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { SessionStorageService } from '../services/session-storage.service';
import { typeIconUrl } from '../shared/TypeLabel/type-style';
import { fakeImages } from '../testing/image';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { LOADING_TIMINGS, LoadingStore } from './loading.store';
import { capturesOf } from '../testing/captures';

describe('LoadingStore', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  function setup({ automatic = true, maximumMs = 5000, providers = [] as Provider[] } = {}) {
    const fake = fakeImages({ automatic });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        fake.provider,
        { provide: LOADING_TIMINGS, useValue: { minimumMs: 0, maximumMs } },
        providers,
      ],
    });
    const store = TestBed.inject(LoadingStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    const flushList = () =>
      http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    const flushCaptures = (...pokemonIds: number[]) =>
      http.expectOne(CAPTURES_URL).flush(capturesOf(pokemonIds));
    const ready = () =>
      vi.waitFor(() => {
        TestBed.tick();
        expect(store.active()).toBe(false);
      });
    const names = () => fake.urls().flatMap((url) => url.split('/pokemon/')[1] ?? []);
    return { ...fake, store, http, flushList, flushCaptures, ready, names };
  }

  it('loads the list and the images a guest can see before opening the app', async () => {
    const { store, flushList, ready, names, http } = setup();
    expect(store.active()).toBe(true);

    flushList();
    await ready();

    expect(store.progress()).toBe(100);
    expect(names()).toMatchSnapshot();
    http.verify();
  });

  it('loads every image of a logged in user before opening the app, each one once', async () => {
    storeSession();
    const { store, flushList, flushCaptures, ready, names } = setup();

    flushList();
    TestBed.tick();
    expect(store.active()).toBe(true);
    flushCaptures(2);
    await ready();

    expect(names()).toMatchSnapshot();
    expect(new Set(names()).size).toBe(names().length);
  });

  it('loads the landscapes and the type labels of the minigame', async () => {
    const { flushList, ready, urls } = setup();

    flushList();
    await ready();

    expect(urls()).toContain('assets/backgrounds/volcano.svg');
    expect(urls()).toContain(typeIconUrl('fire'));
  });

  it('spares the data of users who ask for it', async () => {
    vi.stubGlobal('navigator', { connection: { saveData: true } });
    storeSession();
    const { flushList, flushCaptures, ready, names } = setup();

    flushList();
    flushCaptures();
    await ready();

    expect(names()).not.toContain('other/official-artwork/2.png');
  });

  it('shows up again after logging in, but not after logging out', async () => {
    const { store, flushList, flushCaptures, ready } = setup();
    flushList();
    await ready();
    const session = TestBed.inject(SessionStorageService);

    session.save(ASH_SESSION);
    expect(store.active()).toBe(true);
    TestBed.tick();
    flushCaptures(1);
    await ready();

    session.clear();
    expect(store.active()).toBe(false);
  });

  it('asks for the list again after a failure', async () => {
    const { flushList, flushCaptures, ready, http } = setup();
    http.expectOne(FIRST_GENERATION_URL).flush('boom', { status: 500, statusText: 'Error' });
    await ready();

    TestBed.inject(SessionStorageService).save(ASH_SESSION);
    TestBed.tick();
    flushList();
    flushCaptures();
    await ready();
  });

  it('opens the app anyway when loading takes too long', async () => {
    const { store, ready } = setup({ automatic: false, maximumMs: 10 });

    await ready();

    expect(store.progress()).toBe(0);
  });

  it('drops a load whose session ended halfway', async () => {
    storeSession();
    const { store, flushList, ready, http } = setup();
    http.expectOne(CAPTURES_URL);

    TestBed.inject(SessionStorageService).clear();
    TestBed.tick();
    flushList();
    await ready();

    expect(store.preparedToken()).toBeNull();
  });

  it('stays up on the server, which loads nothing', () => {
    const { store, urls } = setup({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });

    expect(store.active()).toBe(true);
    expect(urls()).toEqual([]);
  });
});
