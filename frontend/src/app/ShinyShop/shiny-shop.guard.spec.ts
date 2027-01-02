import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { ShinyShop } from '../models/shiny-shop.model';
import { SHINY_SHOP_URL } from '../services/shiny-shop.service';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { shinyShopOf } from '../testing/shiny-shop';
import { shinyShopGuard } from './shiny-shop.guard';

describe('shinyShopGuard', () => {
  afterEach(() => localStorage.clear());

  /** Where opening the address of the shop ends: `true`, or the page it goes to instead */
  async function open(shop: ShinyShop | 'visitor' | 'down') {
    storeSession(shop === 'visitor' ? null : ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const result = TestBed.runInInjectionContext(
      () => shinyShopGuard(null as never, null as never) as Promise<true | UrlTree>,
    );
    const http = TestBed.inject(HttpTestingController);
    await settle();
    if (shop === 'down') {
      http.expectOne(SHINY_SHOP_URL).flush(null, { status: 500, statusText: 'Error' });
    } else if (shop !== 'visitor') {
      http.expectOne(SHINY_SHOP_URL).flush(shop);
    }
    const answer = await result;
    return answer === true ? true : TestBed.inject(Router).serializeUrl(answer);
  }

  it('opens with tokens, or with an upgrade bought', async () => {
    expect(await open(shinyShopOf({ shinyTokens: 1 }))).toBe(true);
    TestBed.resetTestingModule();
    expect(await open(shinyShopOf({ shinyTokens: 0, owned: ['fame'] }))).toBe(true);
  });

  it.each([
    ['without the door', shinyShopOf({ shinyTokens: 0 })],
    ['to a visitor', 'visitor' as const],
    ['when the server cannot say', 'down' as const],
  ])('goes to the Shop %s', async (_, shop) => {
    expect(await open(shop)).toBe('/shop');
  });
});
