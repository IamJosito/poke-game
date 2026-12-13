import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MINE_URL } from '../services/mine.service';
import { PRICES_URL } from '../services/price.service';
import { WALLET_URL } from '../services/wallet.service';
import { WORKSHOP_URL } from '../services/workshop.service';
import { settle } from '../testing/inventory';
import { boardOf, flushMine, mineOf } from '../testing/mine';
import { ASH_SESSION, storeSession } from '../testing/session';
import { MineStore } from './mine.store';
import { PriceStore } from './price.store';
import { WalletStore } from './wallet.store';
import { WorkshopStore } from './workshop.store';

const EXPEDITION = `${MINE_URL}/expedition`;
const HITS = `${EXPEDITION}/hits`;

describe('MineStore', () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  async function setup(changes = {}, loggedIn = true) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const store = TestBed.inject(MineStore);
    const http = TestBed.inject(HttpTestingController);
    store.show();
    TestBed.tick();
    if (loggedIn) {
      await flushMine(http, changes);
      TestBed.tick();
    }
    return { store, http };
  }

  async function answer(
    http: HttpTestingController,
    url: string,
    body: unknown,
    options?: { status: number; statusText: string },
  ) {
    await settle();
    http.expectOne(url).flush(body as object, options);
    await settle();
  }

  it('asks nothing for a visitor', async () => {
    const { store, http } = await setup({}, false);

    expect(await store.start('wide')).toBe('failed');
    expect(await store.leave()).toBe(false);
    expect(await store.buy('iron')).toBe('failed');
    expect(await store.equip('wood')).toBe(false);
    expect(store.loaded()).toBe(false);
    http.verify();
  });

  it('refills the energy by itself as time goes by', async () => {
    vi.useFakeTimers();
    const { store, http } = await setup({ energy: 40, secondsToNext: 10 });

    expect([store.energy(), store.secondsToNext()]).toEqual([40, 10]);
    vi.advanceTimersByTime(4000);
    expect([store.energy(), store.secondsToNext()]).toEqual([40, 6]);
    vi.advanceTimersByTime(6000);
    expect([store.energy(), store.secondsToNext()]).toEqual([65, 600]);
    vi.advanceTimersByTime(1_200_000);
    expect([store.energy(), store.secondsToNext()]).toEqual([100, 0]);
    http.verify();
  });

  it('starts an expedition, or says there is no energy', async () => {
    const { store, http } = await setup();

    const refused = store.start('wide');
    await answer(http, EXPEDITION, { code: 'NO_ENERGY' }, { status: 409, statusText: 'Conflict' });
    await answer(http, MINE_URL, mineOf({ energy: 0 }));
    expect(await refused).toBe('noEnergy');

    const started = store.start('narrow');
    await settle();
    const request = http.expectOne(EXPEDITION);
    expect(request.request.body).toEqual({ layout: 'narrow' });
    request.flush(mineOf({ energy: 95, expedition: boardOf() }));
    expect(await started).toBe('started');
    expect(store.board()).toEqual(boardOf());
  });

  it('digs at once and finishes with what the server gives', async () => {
    const { store, http } = await setup({ expedition: boardOf() });
    TestBed.inject(WorkshopStore).show();
    TestBed.tick();
    await answer(http, WORKSHOP_URL, { materials: [], recipeItems: [], unlockedRecipes: [] });

    const first = store.hit(3);
    expect(store.board()!.clicks).toBe(1);
    const second = store.hit(1);
    expect(store.board()!.clicks).toBe(2);
    await answer(http, HITS, { mine: mineOf(), result: null });
    // The first answer does not take the rock back to where it was
    expect(store.board()!.clicks).toBe(2);
    const result = { reason: 'collapsed', collected: [{ itemId: 'gold', quantity: 7 }] };
    await answer(http, HITS, { mine: mineOf(), result });

    expect(await first).toBe(true);
    expect(await second).toBe(true);
    expect(store.board()).toBeNull();
    expect(store.finished()!.result).toEqual(result);
    expect(store.finished()!.board.clicks).toBe(2);
    await answer(http, WORKSHOP_URL, { materials: [], recipeItems: [], unlockedRecipes: [] });
    store.closeResult();
    expect(store.finished()).toBeNull();
    // Without an expedition there is nothing to hit
    expect(await store.hit(0)).toBe(true);
    http.verify();
  });

  it('takes the rock of the server back when a hit fails', async () => {
    const { store, http } = await setup({ expedition: boardOf() });

    const hit = store.hit(3);
    await answer(http, HITS, {}, { status: 500, statusText: 'Error' });
    await answer(http, MINE_URL, mineOf({ expedition: boardOf() }));

    expect(await hit).toBe(false);
    expect(store.board()).toEqual(boardOf());
  });

  it('leaves the mine', async () => {
    const { store, http } = await setup({ expedition: boardOf() });

    const failed = store.leave();
    await answer(http, EXPEDITION, {}, { status: 500, statusText: 'Error' });
    await answer(http, MINE_URL, mineOf({ expedition: boardOf() }));
    expect(await failed).toBe(false);

    const left = store.leave();
    await answer(http, EXPEDITION, { mine: mineOf(), result: { reason: 'left', collected: [] } });
    expect(await left).toBe(true);
    expect(store.finished()!.result.reason).toBe('left');
  });

  it.each([
    [402, 'NOT_ENOUGH_MONEY', 'notEnoughMoney'],
    [409, 'MISSING_MATERIALS', 'missingMaterials'],
    [409, 'OUT_OF_ORDER', 'rejected'],
    [409, 'PRICE_CHANGED', 'priceChanged'],
    [500, '', 'failed'],
  ])('says why a pickaxe was not bought (%i %s)', async (status, code, outcome) => {
    const { store, http } = await setup();

    const bought = store.buy('iron');
    await answer(
      http,
      `${MINE_URL}/pickaxes/iron/buy?expectedPrice=2000`,
      { code },
      { status, statusText: 'No' },
    );
    await answer(http, MINE_URL, mineOf());

    expect(await bought).toBe(outcome);
  });

  it('asks for the mine again when the prices change', async () => {
    const { store, http } = await setup();

    TestBed.inject(PriceStore).refresh();
    TestBed.tick();
    http.expectOne(PRICES_URL).flush({ prices: [] });
    await answer(http, MINE_URL, mineOf({ energy: 7 }));

    expect(store.energy()).toBe(7);
    http.verify();
  });

  it('asks again for the money and the materials after buying', async () => {
    const { store, http } = await setup();
    TestBed.inject(WalletStore).show();
    TestBed.inject(WorkshopStore).show();
    TestBed.tick();
    await settle();
    http.match(WALLET_URL).forEach((r) => r.flush({ pokedollars: 9000, shinyTokens: 0 }));
    http.match(WORKSHOP_URL).forEach((r) => r.flush({ materials: [] }));
    await settle();

    const bought = store.buy('iron');
    await answer(
      http,
      `${MINE_URL}/pickaxes/iron/buy?expectedPrice=2000`,
      mineOf({ equipped: 'iron' }),
    );

    expect(await bought).toBe('bought');
    expect(store.equipped()).toBe('iron');
    await settle();
    expect(http.match(WALLET_URL)).toHaveLength(1);
    expect(http.match(WORKSHOP_URL)).toHaveLength(1);
  });

  it('changes the pickaxe', async () => {
    const { store, http } = await setup();

    const changed = store.equip('wood');
    await answer(http, `${MINE_URL}/pickaxe`, mineOf({ equipped: 'wood' }));
    expect(await changed).toBe(true);
    expect(store.equipped()).toBe('wood');

    const refused = store.equip('gold');
    await answer(http, `${MINE_URL}/pickaxe`, {}, { status: 409, statusText: 'Conflict' });
    await answer(http, MINE_URL, mineOf());
    expect(await refused).toBe(false);
  });
});
