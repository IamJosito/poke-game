import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ShinyShop } from '../../models/shiny-shop.model';
import { SHINY_SHOP_URL } from '../../services/shiny-shop.service';
import { snapshotHtml } from '../../testing/html';
import { settle } from '../../testing/inventory';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { shinyShopOf } from '../../testing/shiny-shop';
import { ShinyDoorComponent } from './shiny-door';

describe('ShinyDoorComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(shop: ShinyShop | null) {
    storeSession(shop ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ShinyDoorComponent);
    const http = TestBed.inject(HttpTestingController);
    TestBed.tick();
    await settle();
    if (shop) {
      http.expectOne(SHINY_SHOP_URL).flush(shop);
    }
    await settle();
    await fixture.whenStable();
    http.verify();
    return fixture.nativeElement as HTMLElement;
  }

  it('is there from the first token', async () => {
    const element = await setup(shinyShopOf({ shinyTokens: 1 }));

    const door = element.querySelector<HTMLAnchorElement>('[data-shiny-door]')!;
    expect(door.getAttribute('href')).toBe('/shop/tokens');
    expect(element.querySelector('[data-door-tokens]')!.textContent).toBe('1');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('stays once an upgrade was bought, with no tokens left', async () => {
    const element = await setup(shinyShopOf({ shinyTokens: 0, owned: ['fame'] }));

    expect(element.querySelector('[data-shiny-door]')).not.toBeNull();
  });

  it('is not there before the first token, nor for a visitor', async () => {
    const element = await setup(shinyShopOf({ shinyTokens: 0 }));
    expect(element.querySelector('[data-shiny-door]')).toBeNull();

    TestBed.resetTestingModule();
    const visitor = await setup(null);
    expect(visitor.querySelector('[data-shiny-door]')).toBeNull();
  });
});
