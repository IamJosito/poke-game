import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CHECKOUT_URL } from '../../../services/inventory.service';
import { PRICES_URL } from '../../../services/price.service';
import { WALLET_URL } from '../../../services/wallet.service';
import { CartStore } from '../../../Shop/cart.store';
import { InventoryStore } from '../../../store/inventory.store';
import { WalletStore } from '../../../store/wallet.store';
import { snapshotHtml } from '../../../testing/html';
import { flushInventory, inventoryOf, settle } from '../../../testing/inventory';
import { storeSession } from '../../../testing/session';
import { QuickShopComponent } from './quick-shop';

describe('QuickShopComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(pokedollars = 5000) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(InventoryStore).show();
    TestBed.inject(WalletStore).show();
    const fixture = TestBed.createComponent(QuickShopComponent);
    const closed = vi.fn();
    const bought = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentInstance.bought.subscribe(bought);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(PRICES_URL).flush({ prices: [] });
    await flushInventory(http, { pokeballs: [] });
    http.expectOne(WALLET_URL).flush({ pokedollars, shinyTokens: 0 });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const click = async (selector: string) => {
      find(selector)!.click();
      await fixture.whenStable();
    };
    return { fixture, http, element, closed, bought, find, text, click };
  }

  it('sells the balls and the berries in two tabs, with a cart of its own', async () => {
    const { element, find, text, click } = await setup();

    expect(text('[data-balance]')).toBe('₽5,000');
    expect(find('[data-item="poke-ball"]')).not.toBeNull();
    expect(find('[data-item="razz-berry"]')).toBeNull();
    expect(text('[data-empty-cart]')).toBe('The cart is empty.');
    expect(snapshotHtml(element)).toMatchSnapshot();

    await click('[data-item="poke-ball"] [data-add]');
    expect(text('[data-line="poke-ball"]')).toContain('Poké Ball');
    expect(text('[data-total]')).toMatch(/^Total₽[\d,]+$/);
    expect(text('[data-pay]')).toMatch(/^Pay ₽/);

    await click('[data-segment="berries"]');
    expect(find('[data-item="poke-ball"]')).toBeNull();
    expect(element.querySelectorAll('[data-item]').length).toBeGreaterThan(0);
    // The cart of the shop is another one
    expect(TestBed.inject(CartStore).lines()).toHaveLength(0);
  });

  it('says how much money is missing on the button, and does not charge', async () => {
    const { fixture, http, element, find, text, click } = await setup(10);
    await click('[data-item="poke-ball"] [data-add]');

    expect(text('[data-pay]')).toMatch(/^Missing ₽[\d,]+$/);
    expect(find<HTMLButtonElement>('[data-pay]')!.disabled).toBe(true);
    expect(snapshotHtml(element)).toMatchSnapshot();

    await fixture.componentInstance['pay']();
    http.expectNone(CHECKOUT_URL);
  });

  it('pays with the checkout of the shop, empties the cart and closes', async () => {
    const { fixture, http, closed, bought, click } = await setup();
    await click('[data-item="poke-ball"] [data-add]');
    await click('[data-pay]');

    const request = http.expectOne(CHECKOUT_URL);
    expect(request.request.body.items).toEqual([{ kind: 'ball', id: 'poke-ball', quantity: 1 }]);
    request.flush({
      charged: request.request.body.total,
      gifts: [],
      wallet: { pokedollars: 4000, shinyTokens: 0 },
      inventory: inventoryOf({ pokeballs: [{ id: 'poke-ball', quantity: 1 }] }),
    });
    await settle();
    await fixture.whenStable();

    expect(bought).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(WalletStore).wallet().pokedollars).toBe(4000);
  });

  it('keeps the cart and says why when the server refuses', async () => {
    const { fixture, http, closed, find, text, click } = await setup();
    await click('[data-item="poke-ball"] [data-add]');
    await click('[data-pay]');
    http
      .expectOne(CHECKOUT_URL)
      .flush({ error: 'no' }, { status: 402, statusText: 'Payment Required' });
    await settle();
    await fixture.whenStable();

    expect(text('[data-status]')).toBe('You do not have enough pokédollars for this cart.');
    expect(find('[data-line="poke-ball"]')).not.toBeNull();
    expect(closed).not.toHaveBeenCalled();
  });

  it('closes with the cross', async () => {
    const { closed, click } = await setup();
    await click('[data-close-x]');
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
