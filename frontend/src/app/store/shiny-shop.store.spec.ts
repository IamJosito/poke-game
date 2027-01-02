import { PRICES_URL } from '../services/price.service';
import { InventoryStore } from './inventory.store';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SessionStorageService } from '../services/session-storage.service';
import { SHINY_SHOP_URL } from '../services/shiny-shop.service';
import { WALLET_URL } from '../services/wallet.service';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { shinyShopOf } from '../testing/shiny-shop';
import { ShinyShopStore } from './shiny-shop.store';

describe('ShinyShopStore', () => {
  afterEach(() => localStorage.clear());

  function setup() {
    storeSession(ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const store = TestBed.inject(ShinyShopStore);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    const load = async (shop = shinyShopOf({ owned: ['fame'] })) => {
      const loading = store.load();
      http.expectOne(SHINY_SHOP_URL).flush(shop);
      await loading;
    };
    return { store, http, load };
  }

  it('says which upgrades the account has', async () => {
    const { store, load } = setup();
    expect(store.has('fame')).toBe(false);

    await load();

    expect(store.has('fame')).toBe(true);
    expect(store.has('camp')).toBe(false);
    expect(store.tokens()).toBe(12);
  });

  it('asks again only for what was already asked for', async () => {
    const { store, http, load } = setup();
    await store.reload();
    http.expectNone(SHINY_SHOP_URL);

    await load();
    const reloading = store.reload();
    http.expectOne(SHINY_SHOP_URL).flush(shinyShopOf());
    await reloading;

    expect(store.has('fame')).toBe(false);
  });

  it.each([
    ['ALREADY_OWNED', 'alreadyOwned'],
    ['NOT_AVAILABLE', 'notAvailable'],
    [undefined, 'failed'],
  ])('tells a refusal %s', async (code, result) => {
    const { store, http, load } = setup();
    await load();

    const buying = store.buy('camp');
    http
      .expectOne(`${SHINY_SHOP_URL}/camp/buy`)
      .flush({ code }, { status: 409, statusText: 'Conflict' });
    await settle();
    http.expectOne(SHINY_SHOP_URL).flush(shinyShopOf());
    http.match(WALLET_URL).forEach((wallet) => wallet.flush({ pokedollars: 0, shinyTokens: 0 }));

    expect(await buying).toBe(result);
  });

  it('forgets the upgrades when the session ends', async () => {
    const { store, load } = setup();
    await load();

    TestBed.inject(SessionStorageService).clear();
    TestBed.tick();

    expect(store.has('fame')).toBe(false);
    await store.load();
    expect(store.shop()).toBeNull();
  });

  it('asks for the prices again after buying what lowers them', async () => {
    const { store, http, load } = setup();
    await load();
    const buying = store.buy('regular-customer');
    http
      .expectOne(`${SHINY_SHOP_URL}/regular-customer/buy`)
      .flush({ owned: ['regular-customer'], wallet: { pokedollars: 0, shinyTokens: 0 } });
    await buying;

    http.expectOne(PRICES_URL).flush({ prices: [], shopPercent: 90 });
  });

  it('asks for the inventory again after buying what changes how berries work', async () => {
    const { store, http, load } = setup();
    await load();
    const inventory = TestBed.inject(InventoryStore);
    const reload = vi.spyOn(inventory, 'load');

    const buying = store.buy('lasting-berries');
    http.expectOne(`${SHINY_SHOP_URL}/lasting-berries/buy`).flush({
      owned: ['lasting-berries'],
      wallet: { pokedollars: 0, shinyTokens: 2 },
    });
    await buying;

    expect(reload).toHaveBeenCalled();
  });
});
