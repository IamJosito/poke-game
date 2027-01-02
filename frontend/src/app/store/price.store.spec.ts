import { SessionStorageService } from '../services/session-storage.service';
import { ASH_SESSION, storeSession } from '../testing/session';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PRICES_URL } from '../services/price.service';
import { CartStore } from '../Shop/cart.store';
import { settle } from '../testing/inventory';
import { PriceStore } from './price.store';

describe('PriceStore', () => {
  function setup(platform = 'browser') {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: platform },
      ],
    });
    return { store: TestBed.inject(PriceStore), http: TestBed.inject(HttpTestingController) };
  }

  const luxury = (price: number) => ({
    prices: [{ kind: 'ball', id: 'luxury-ball', price }],
  });

  it('keeps the changed prices over those of the catalog, in the cart too', async () => {
    const { store, http } = setup();
    const cart = TestBed.inject(CartStore);
    cart.add('ball', 'luxury-ball', 2);
    http.expectNone(PRICES_URL);
    expect(cart.total()).toBe(6000);

    void store.load();
    http.expectOne(PRICES_URL).flush(luxury(10));
    await settle();

    expect(store.priceOf('ball', 'luxury-ball')).toBe(10);
    expect(store.priceOf('ball', 'poke-ball')).toBe(200);
    expect(store.priceOf('ball', 'master-ball')).toBeNull();
    expect(cart.total()).toBe(20);
  });

  it('keeps only the last answer, and what it had when a request fails', async () => {
    const { store, http } = setup();
    void store.load();
    store.refresh();
    const [older, newer] = http.match(PRICES_URL);
    newer.flush(luxury(30));
    older.flush(luxury(20));
    await settle();
    expect(store.priceOf('ball', 'luxury-ball')).toBe(30);
    expect(store.version()).toBe(1);

    void store.load();
    http.expectOne(PRICES_URL).flush(null, { status: 500, statusText: 'Error' });
    await settle();
    expect(store.priceOf('ball', 'luxury-ball')).toBe(30);
  });

  it('charges the training zone as the catalog says, unless an admin changed it', async () => {
    const { store, http } = setup();
    expect(store.trainingPrice('point')).toBe(5);
    expect(store.trainingPrice('move')).toBe(250);

    void store.load();
    http.expectOne(PRICES_URL).flush({ prices: [{ kind: 'training', id: 'nature', price: 90 }] });
    await settle();

    expect(store.trainingPrice('nature')).toBe(90);
    expect(store.trainingPrice('ability')).toBe(500);
  });

  it('asks nothing on the server', async () => {
    const { store, http } = setup('server');

    await store.load();

    http.expectNone(PRICES_URL);
    expect(store.changed()).toMatchSnapshot();
  });

  it('takes off what the upgrades of the account lower, rounded once for each unit', async () => {
    storeSession(ASH_SESSION);
    const { store, http } = setup();
    const cart = TestBed.inject(CartStore);
    cart.add('ball', 'luxury-ball', 3);

    void store.load();
    http.expectOne(PRICES_URL).flush({ ...luxury(205), shopPercent: 90, trainingPercent: 50 });
    await settle();

    expect(store.priceOf('ball', 'luxury-ball')).toBe(185);
    expect(cart.total()).toBe(555);
    expect(store.priceOf('ball', 'poke-ball')).toBe(180);
    expect(store.priceOf('ball', 'master-ball')).toBeNull();
    expect(store.trainingPrice('point')).toBe(3);
    expect(store.trainingPrice('move')).toBe(125);

    // Another session has its own discounts
    TestBed.inject(SessionStorageService).clear();
    expect(store.priceOf('ball', 'poke-ball')).toBe(200);
    expect(store.trainingPrice('point')).toBe(5);
    localStorage.clear();
  });
});
