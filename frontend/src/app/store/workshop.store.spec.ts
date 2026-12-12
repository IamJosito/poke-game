import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SessionStorageService } from '../services/session-storage.service';
import { WORKSHOP_URL } from '../services/workshop.service';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { flushWorkshop, POKE_BALL_MATERIALS } from '../testing/workshop';
import { WorkshopStore } from './workshop.store';

const UNLOCK_URL = `${WORKSHOP_URL}/recipes/great-ball/unlock`;

describe('WorkshopStore', () => {
  afterEach(() => localStorage.clear());

  function setup(loggedIn = true) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const store = TestBed.inject(WorkshopStore);
    const http = TestBed.inject(HttpTestingController);
    return { store, http };
  }

  async function shown() {
    const context = setup();
    context.store.show();
    TestBed.tick();
    await flushWorkshop(context.http, {
      materials: POKE_BALL_MATERIALS,
      recipeItems: [{ itemId: 'recipe-great-ball', quantity: 1 }],
    });
    return context;
  }

  const fail = (status: number) => [null, { status, statusText: 'Error' }] as const;

  it('remembers the last three materials used, the latest first, until the session ends', async () => {
    storeSession(ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const store = TestBed.inject(WorkshopStore);
    TestBed.tick();

    store.use(['copper']);
    store.use(['iron']);
    store.use(['copper']);
    expect(store.recent()).toEqual(['copper', 'iron']);
    store.use(['gold', 'diamond']);
    expect(store.recent()).toEqual(['gold', 'diamond', 'copper']);

    TestBed.inject(SessionStorageService).clear();
    TestBed.tick();
    expect(store.recent()).toEqual([]);
  });

  it('keeps what the server says there is', async () => {
    const { store } = await shown();

    expect(store.materials().get('red-apricorn')).toBe(12);
    expect(store.recipeItems().get('recipe-great-ball')).toBe(1);
    expect(store.unlocked().has('poke-ball')).toBe(true);
  });

  it('asks for nothing without a session', async () => {
    const { store, http } = setup(false);

    store.show();
    TestBed.tick();
    await settle();

    http.expectNone(WORKSHOP_URL);
    expect(store.loaded()).toBe(false);
  });

  it('says it failed only with nothing to show', async () => {
    const { store, http } = setup();
    store.show();
    TestBed.tick();
    await settle();

    http.expectOne(WORKSHOP_URL).flush(...fail(500));
    await settle();
    expect(store.failed()).toBe(true);

    void store.load();
    await flushWorkshop(http);
    expect(store.failed()).toBe(false);

    void store.load();
    await settle();
    http.expectOne(WORKSHOP_URL).flush(...fail(500));
    await settle();
    expect(store.failed()).toBe(false);
  });

  it.each([
    [422, 'noRecipe'],
    [409, 'itemLimit'],
    [400, 'failed'],
  ])('tells why a craft answered %i did nothing', async (status, expected) => {
    const { store, http } = await shown();

    const crafting = store.craft([]);
    await settle();
    http.expectOne(`${WORKSHOP_URL}/craft`).flush(...fail(status));

    expect((await crafting).status).toBe(expected);
  });

  it.each([
    [409, 'already'],
    [404, 'none'],
    [500, 'failed'],
  ])('tells why a recipe answered %i was not used', async (status, expected) => {
    const { store, http } = await shown();

    const unlocking = store.unlock('great-ball');
    await settle();
    http.expectOne(UNLOCK_URL).flush(...fail(status));
    await flushWorkshop(http);

    expect(await unlocking).toBe(expected);
  });
});
