import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SHINY_SHOP_URL } from '../services/shiny-shop.service';
import { WALLET_URL } from '../services/wallet.service';
import { snapshotHtml } from '../testing/html';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { shinyShopOf } from '../testing/shiny-shop';
import { ShinyShopComponent } from './shiny-shop.component';

describe('ShinyShopComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(shop = shinyShopOf(), failed = false) {
    storeSession(ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ShinyShopComponent);
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const update = async () => {
      await settle();
      await fixture.whenStable();
    };
    await update();
    const request = http.expectOne(SHINY_SHOP_URL);
    if (failed) {
      request.flush(null, { status: 500, statusText: 'Error' });
    } else {
      request.flush(shop);
    }
    await update();
    http
      .match(WALLET_URL)
      .forEach((wallet) => wallet.flush({ pokedollars: 7224, shinyTokens: shop.shinyTokens }));
    await update();

    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const all = (selector: string) => [...element.querySelectorAll<HTMLElement>(selector)];
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const click = async (selector: string) => {
      find(selector)!.click();
      await update();
    };
    const card = (id: string) => `[data-upgrade="${id}"]`;
    const screen = () => snapshotHtml(find('main')!);
    const dialog = () => snapshotHtml(find('app-upgrade-dialog')!);
    return { http, element, find, all, text, click, card, update, screen, dialog };
  }

  it('shows every upgrade with its price and what is missing for the dear ones', async () => {
    const { all, text, find, card, screen } = await setup();

    expect(all('[data-upgrade]')).toHaveLength(37);
    expect(text('[data-tokens]')).toBe('12');
    expect(text(card('shiny-charm'))).toContain('Today: 1% shiny');
    expect(find<HTMLButtonElement>(`${card('shiny-charm')} [data-buy]`)!.disabled).toBe(false);
    expect(text(card('shiny-chain'))).toContain('3 short');
    expect(find<HTMLButtonElement>(`${card('shiny-chain')} [data-buy]`)!.disabled).toBe(true);
    // What only the shop has says nothing about today
    expect(text(card('sparkle-throw'))).not.toContain('Today');
    expect(screen()).toMatchSnapshot();
  });

  it('keeps what cannot be bought yet with its button off', async () => {
    const { find, text, card } = await setup(shinyShopOf({}, ['shiny-charm']));

    expect(find<HTMLButtonElement>(`${card('shiny-charm')} [data-buy]`)!.disabled).toBe(true);
    expect(text(card('shiny-charm'))).not.toContain('short');
  });

  it('shows only the upgrades of the group chosen', async () => {
    const { all, click } = await setup();

    await click('[data-group="daycare"]');

    expect(all('[data-upgrade]').map((card) => card.dataset['upgrade'])).toEqual([
      'incubator',
      'daycare-slots',
      'mystery-egg',
      'twins',
    ]);
  });

  it('asks before buying, and then says it is got', async () => {
    const { http, click, card, text, update, screen, dialog, find } = await setup();

    await click(`${card('shiny-charm')} [data-buy]`);
    expect(text('[data-price]')).toBe('10 tokens');
    expect(text('[data-left]')).toBe('2 tokens');
    expect(dialog()).toMatchSnapshot('asking');

    await click('[data-confirm]');
    http
      .expectOne(`${SHINY_SHOP_URL}/shiny-charm/buy`)
      .flush({ owned: ['shiny-charm'], wallet: { pokedollars: 7224, shinyTokens: 2 } });
    await update();

    expect(text('[data-remains]')).toBe('You have 2 tokens left.');
    expect(dialog()).toMatchSnapshot('got');

    await click('[data-keep-looking]');
    expect(find('app-upgrade-dialog')).toBeNull();
    expect(text(card('shiny-charm'))).toContain('Owned');
    expect(text('[data-tokens]')).toBe('2');
    expect(screen()).toMatchSnapshot('owned');
  });

  it('closes without buying', async () => {
    const { click, card, find } = await setup();

    await click(`${card('dex-radar')} [data-buy]`);
    await click('[data-cancel]');
    expect(find('app-upgrade-dialog')).toBeNull();

    await click(`${card('dex-radar')} [data-buy]`);
    find('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await settle();
    await click('[data-upgrade="dex-radar"] [data-buy]');
    await click('[data-close-x]');
    expect(find('app-upgrade-dialog')).toBeNull();
  });

  it('says why the server did not sell it and brings the shop up to date', async () => {
    const { http, click, card, text, update, find } = await setup();
    await click(`${card('shiny-charm')} [data-buy]`);
    await click('[data-confirm]');

    http
      .expectOne(`${SHINY_SHOP_URL}/shiny-charm/buy`)
      .flush({ code: 'NOT_ENOUGH_TOKENS' }, { status: 409, statusText: 'Conflict' });
    await update();
    http.expectOne(SHINY_SHOP_URL).flush(shinyShopOf({ shinyTokens: 1 }));
    http.match(WALLET_URL).forEach((wallet) => wallet.flush({ pokedollars: 0, shinyTokens: 1 }));
    await update();

    expect(text('[data-refusal]')).toBe('You no longer have enough tokens.');
    expect(find<HTMLButtonElement>('[data-confirm]')!.disabled).toBe(true);
  });

  it('offers to try again when the shop cannot be loaded', async () => {
    const { http, click, all, find, screen } = await setup(shinyShopOf(), true);
    expect(find('[data-failed]')).not.toBeNull();
    expect(screen()).toMatchSnapshot();

    await click('[data-retry]');
    http.expectOne(SHINY_SHOP_URL).flush(shinyShopOf());
    await settle();
    TestBed.tick();

    expect(all('[data-upgrade]')).toHaveLength(37);
  });
});
