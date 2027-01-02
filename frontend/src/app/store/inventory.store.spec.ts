import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CartLine } from '../models/inventory.model';
import { GuestProgressService } from '../services/guest-progress.service';
import { CHECKOUT_URL, INVENTORY_URL } from '../services/inventory.service';
import { SessionStorageService } from '../services/session-storage.service';
import { flushInventory, inventoryOf, settle } from '../testing/inventory';
import { storeSession } from '../testing/session';
import { InventoryStore } from './inventory.store';
import { WalletStore } from './wallet.store';

const CART: CartLine[] = [
  { kind: 'ball', id: 'poke-ball', quantity: 10 },
  { kind: 'card-style', id: 'league-pass', quantity: 1 },
];

describe('InventoryStore', () => {
  afterEach(() => localStorage.clear());

  function setup({ session = true, platform = 'browser' } = {}) {
    storeSession(session ? undefined : null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: platform },
      ],
    });
    const store = TestBed.inject(InventoryStore);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    return { store, http, guest: TestBed.inject(GuestProgressService) };
  }

  async function shown(options: Parameters<typeof setup>[0] = {}) {
    const context = setup(options);
    context.store.show();
    TestBed.tick();
    return context;
  }

  it('asks for the inventory only once something needs it, and again for each session', async () => {
    const { store, http } = setup();
    http.expectNone(INVENTORY_URL);
    expect(store.loaded()).toBe(false);

    store.show();
    TestBed.tick();
    await flushInventory(http, {
      pokeballs: [
        { id: 'poke-ball', quantity: 10 },
        { id: 'dusk-ball', quantity: 2 },
      ],
      cosmetics: ['card-style:league-pass'],
    });

    expect(store.loaded()).toBe(true);
    expect(store.ballCount()).toBe(12);
    expect(store.balls().get('dusk-ball')).toBe(2);
    expect(store.owns('card-style', 'league-pass')).toBe(true);
    expect(store.owns('trainer-sprite', 'brock')).toBe(false);

    TestBed.inject(SessionStorageService).save({
      token: 'misty-token',
      user: { id: 2, username: 'misty' },
    });
    TestBed.tick();
    expect(store.loaded()).toBe(false);
    http.expectOne(INVENTORY_URL).flush('boom', { status: 500, statusText: 'Error' });
    await settle();
    expect(store.loaded()).toBe(false);
    http.verify();
  });

  it('tells about the starter pack until it is dismissed', async () => {
    const { store, http } = await shown();
    await flushInventory(http, { starterPack: 10 });

    expect(store.starterBatch()).toEqual([{ itemId: 'poke-ball', quantity: 10 }]);
    store.dismissStarterPack();
    expect(store.starterBatch()).toEqual([]);
  });

  it('takes a ball off at once on a throw, and keeps what the server answers', async () => {
    const { store, http } = await shown();
    await flushInventory(http, { pokeballs: [{ id: 'poke-ball', quantity: 1 }] });

    const thrown = store.throwBall('poke-ball');
    expect(store.ballCount()).toBe(0);
    const request = http.expectOne(`${INVENTORY_URL}/throws`);
    expect(request.request.body).toEqual({ ball: 'poke-ball' });
    request.flush(inventoryOf({ pokeballs: [] }));
    expect(await thrown).toBe(true);

    expect(await store.throwBall('poke-ball')).toBe(false);
    http.expectNone(`${INVENTORY_URL}/throws`);
  });

  it('asks the server again when a throw is not accepted', async () => {
    const { store, http } = await shown();
    await flushInventory(http, { pokeballs: [{ id: 'great-ball', quantity: 2 }] });

    await Promise.all([
      store.throwBall('great-ball'),
      (async () => {
        http
          .expectOne(`${INVENTORY_URL}/throws`)
          .flush({ error: 'none' }, { status: 409, statusText: 'Conflict' });
        await settle();
      })(),
    ]);
    await flushInventory(http, { pokeballs: [{ id: 'great-ball', quantity: 2 }] });

    expect(store.balls().get('great-ball')).toBe(2);
  });

  it('gets a rescue ball, or says that the ones of today are spent', async () => {
    const { store, http } = await shown();
    await flushInventory(http, { pokeballs: [] });

    const granted = store.rescue();
    http.expectOne(`${INVENTORY_URL}/rescue`).flush({
      granted: true,
      rescuesLeft: 4,
      inventory: inventoryOf({ pokeballs: [{ id: 'poke-ball', quantity: 1 }] }),
    });
    expect(await granted).toEqual({ status: 'granted', rescuesLeft: 4 });
    expect(store.ballCount()).toBe(1);

    const spent = store.rescue();
    http
      .expectOne(`${INVENTORY_URL}/rescue`)
      .flush({ granted: false, rescuesLeft: 0, inventory: inventoryOf({ pokeballs: [] }) });
    expect(await spent).toEqual({ status: 'spent', rescuesLeft: 0 });
  });

  it('buys a cart for the account and updates the wallet with what the server charged', async () => {
    const { store, http } = await shown();
    await flushInventory(http);
    const wallet = TestBed.inject(WalletStore);

    const bought = store.checkout(CART, 7000);
    const request = http.expectOne(CHECKOUT_URL);
    expect(request.request.body).toEqual({ items: CART, total: 7000 });
    request.flush({
      charged: 7000,
      gifts: [{ id: 'premier-ball', quantity: 1 }],
      wallet: { pokedollars: 300, shinyTokens: 2 },
      inventory: inventoryOf({ cosmetics: ['card-style:league-pass'] }),
    });

    expect(await bought).toEqual({
      status: 'bought',
      charged: 7000,
      gifts: [{ id: 'premier-ball', quantity: 1 }],
    });
    expect(wallet.wallet()).toEqual({ pokedollars: 300, shinyTokens: 2 });
    expect(store.owns('card-style', 'league-pass')).toBe(true);
  });

  it('says why a purchase was refused, and buys nothing without a cart', async () => {
    const { store, http } = await shown();
    await flushInventory(http);
    const refusals = [
      [402, 'notEnoughMoney'],
      [409, 'alreadyOwned'],
      [400, 'invalid'],
      [500, 'failed'],
    ] as const;

    for (const [status, reason] of refusals) {
      const refused = store.checkout(CART, 7000);
      http.expectOne(CHECKOUT_URL).flush({ error: 'no' }, { status, statusText: 'No' });
      expect(await refused).toEqual({ status: reason });
    }
    expect(await store.checkout([], 0)).toEqual({ status: 'invalid' });
    http.expectNone(CHECKOUT_URL);
  });

  it('buys nothing when a line no longer fits, and brings back the real counts', async () => {
    const { store, http } = await shown();
    await flushInventory(http);

    const refused = store.checkout(CART, 7000);
    http
      .expectOne(CHECKOUT_URL)
      .flush({ code: 'ITEM_LIMIT' }, { status: 409, statusText: 'Conflict' });
    await flushInventory(http, { pokeballs: [{ id: 'poke-ball', quantity: 999 }] });

    expect(await refused).toEqual({ status: 'itemLimit' });
    expect(store.balls().get('poke-ball')).toBe(999);
  });

  it('buys nothing when the prices changed', async () => {
    const { store, http } = await shown();
    await flushInventory(http);

    const refused = store.checkout(CART, 7000);
    http
      .expectOne(CHECKOUT_URL)
      .flush({ code: 'PRICE_CHANGED' }, { status: 409, statusText: 'Conflict' });

    expect(await refused).toEqual({ status: 'priceChanged' });
  });

  it('has nothing for a visitor, and asks the server for nothing', async () => {
    const { store, http } = await shown({ session: false });

    expect(store.loaded()).toBe(false);
    expect(store.ballCount()).toBe(0);
    expect(await store.throwBall('poke-ball')).toBe(false);
    expect(await store.useBerry('pecha-berry')).toBe('none');
    expect(await store.discard('poke-ball', 1)).toBe('failed');
    expect(await store.rescue()).toEqual({ status: 'failed', rescuesLeft: 0 });
    expect(await store.checkout(CART, 7000)).toEqual({ status: 'invalid' });
    await settle();
    http.verify();
  });

  it('uses a berry, which counts down until its time is up', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    try {
      const { store, http } = await shown();
      await flushInventory(http, { berries: [{ id: 'pecha-berry', quantity: 2 }] });
      expect(store.berries().get('pecha-berry')).toBe(2);
      expect(store.activeBerry()).toBeNull();

      const used = store.useBerry('pecha-berry');
      await settle();
      const request = http.expectOne(`${INVENTORY_URL}/berries`);
      expect(request.request.body).toEqual({ berry: 'pecha-berry' });
      request.flush(
        inventoryOf({
          berries: [{ id: 'pecha-berry', quantity: 1 }],
          activeBerry: { id: 'pecha-berry', endsAt: '2026-12-07T10:03:00Z', secondsLeft: 180 },
        }),
      );
      expect(await used).toBe('used');
      // The countdown starts ticking with the next round of Angular
      TestBed.tick();
      expect(store.activeBerry()).toEqual({
        berry: expect.objectContaining({ id: 'pecha-berry', effect: 'more-money' }),
        secondsLeft: 180,
      });
      expect(store.workingBerries().map(({ id }) => id)).toEqual(['pecha-berry']);

      vi.advanceTimersByTime(60_000);
      expect(store.activeBerry()?.secondsLeft).toBe(120);
      vi.advanceTimersByTime(120_000);
      expect(store.activeBerry()).toBeNull();
      expect(store.workingBerries()).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps every berry working with «lasting berries», each counting down', async () => {
    vi.useFakeTimers();
    try {
      const { store, http } = await shown();
      const endsAt = '2026-12-07T10:10:00Z';
      await flushInventory(http, {
        activeBerry: { id: 'rawst-berry', endsAt, secondsLeft: 600 },
        activeBerries: [
          { id: 'rawst-berry', endsAt, secondsLeft: 600 },
          { id: 'cheri-berry', endsAt, secondsLeft: 60 },
        ],
      });
      TestBed.tick();

      expect(store.lastingBerries()).toBe(true);
      expect(store.workingBerries().map(({ id }) => id)).toEqual(['rawst-berry', 'cheri-berry']);
      vi.advanceTimersByTime(60_000);
      expect(store.workingBerries().map(({ id }) => id)).toEqual(['rawst-berry']);
      vi.advanceTimersByTime(540_000);
      expect(store.activeBerry()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses no berry the trainer does not have, and asks again when the server refuses one', async () => {
    const { store, http } = await shown();
    await flushInventory(http, { berries: [{ id: 'cheri-berry', quantity: 1 }] });

    expect(await store.useBerry('rawst-berry')).toBe('none');
    http.expectNone(`${INVENTORY_URL}/berries`);

    const refused = store.useBerry('cheri-berry');
    await settle();
    http
      .expectOne(`${INVENTORY_URL}/berries`)
      .flush({ error: 'none' }, { status: 409, statusText: 'Conflict' });
    expect(await refused).toBe('none');
    await flushInventory(http, { berries: [] });
    expect(store.berries().size).toBe(0);
  });

  it('says a berry could not be used when the server fails', async () => {
    const { store, http } = await shown();
    await flushInventory(http, { berries: [{ id: 'cheri-berry', quantity: 1 }] });

    const failed = store.useBerry('cheri-berry');
    await settle();
    http
      .expectOne(`${INVENTORY_URL}/berries`)
      .flush({ error: 'down' }, { status: 500, statusText: 'Server Error' });
    expect(await failed).toBe('failed');
    await flushInventory(http, { berries: [{ id: 'cheri-berry', quantity: 1 }] });
  });

  it('throws away units and keeps what the server answers', async () => {
    const { store, http } = await shown();
    await flushInventory(http, { pokeballs: [{ id: 'poke-ball', quantity: 5 }] });

    const thrown = store.discard('poke-ball', 3);
    await settle();
    const request = http.expectOne(`${INVENTORY_URL}/discard`);
    expect(request.request.body).toEqual({ itemId: 'poke-ball', quantity: 3 });
    request.flush(inventoryOf({ pokeballs: [{ id: 'poke-ball', quantity: 2 }] }));

    expect(await thrown).toBe('discarded');
    expect(store.balls().get('poke-ball')).toBe(2);
  });

  it.each([
    [409, 'notEnough'],
    [500, 'failed'],
  ])('asks again when throwing away is refused (%i)', async (status, outcome) => {
    const { store, http } = await shown();
    await flushInventory(http);

    const thrown = store.discard('poke-ball', 3);
    await settle();
    http.expectOne(`${INVENTORY_URL}/discard`).flush(null, { status, statusText: 'Error' });

    expect(await thrown).toBe(outcome);
    await flushInventory(http);
  });

  it('asks for nothing on the server', async () => {
    const { store, http } = await shown({ platform: 'server' });

    expect(await store.throwBall('poke-ball')).toBe(false);
    expect(await store.rescue()).toEqual({ status: 'failed', rescuesLeft: 0 });
    expect(await store.checkout(CART, 7000)).toEqual({ status: 'invalid' });
    expect(await store.useBerry('cheri-berry')).toBe('none');
    expect(await store.discard('poke-ball', 1)).toBe('failed');
    http.verify();
  });
});
