import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Inventory } from '../models/inventory.model';
import { CHECKOUT_URL } from '../services/inventory.service';
import { WALLET_URL } from '../services/wallet.service';
import { MoneyEffectsService } from '../shared/Wallet/money-effects.service';
import { snapshotHtml } from '../testing/html';
import { flushInventory, inventoryOf, settle } from '../testing/inventory';
import { storeSession } from '../testing/session';
import { CartStore } from './cart.store';
import { ShopComponent } from './shop.component';

describe('ShopComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(inventory: Partial<Inventory> = {}, pokedollars = 20000) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const spend = vi.spyOn(TestBed.inject(MoneyEffectsService), 'spend').mockReturnValue();
    const fixture = TestBed.createComponent(ShopComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    await flushInventory(http, inventory);
    await fixture.whenStable();
    // The wallet of the title bar is loaded apart, and asks for its balance once it shows
    http.expectOne(WALLET_URL).flush({ pokedollars, shinyTokens: 0 });
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const all = (selector: string) => [...element.querySelectorAll<HTMLElement>(selector)];
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const click = async (selector: string) => {
      find(selector)!.click();
      await fixture.whenStable();
    };
    const type = async (field: HTMLInputElement, value: string) => {
      field.value = value;
      field.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const shelf = () => all('[data-item]').map((item) => item.getAttribute('data-item'));
    const lines = () =>
      all('[data-line]').map((line) => line.textContent!.replace(/\s+/g, ' ').trim());
    return { fixture, http, element, find, all, text, click, type, shelf, lines, spend };
  }

  it('sells the Poké Balls of the catalog, with the inventory beside the cart', async () => {
    const { element, shelf, text, find } = await setup({
      pokeballs: [
        { id: 'poke-ball', quantity: 7 },
        { id: 'premier-ball', quantity: 1 },
      ],
    });

    expect(shelf()).toEqual([
      'poke-ball',
      'heal-ball',
      'great-ball',
      'ultra-ball',
      'repeat-ball',
      'dive-ball',
      'net-ball',
      'nest-ball',
      'dusk-ball',
      'timer-ball',
      'luxury-ball',
    ]);
    expect(text('[data-item="luxury-ball"] [data-price]')).toBe('₽3,000');
    expect(text('[data-empty-cart]')).toBe('The cart is empty.');
    expect(find<HTMLButtonElement>('[data-buy]')!.disabled).toBe(true);
    // The gift ball is not sold, so it cannot be bought again
    expect(find('[data-owned-ball="premier-ball"] [data-add-more]')).toBeNull();
    expect(text('[data-owned-ball="poke-ball"]')).toContain('Poké Ball ×7');
    expect(snapshotHtml(element.querySelector('main')!)).toMatchSnapshot();
  });

  it('leads to the cart from the title bar, with how many items it holds', async () => {
    const { click, find, text } = await setup();
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;

    expect(find('app-screen header [data-open-cart]')).not.toBeNull();
    expect(find('[data-cart-badge]')).toBeNull();
    expect(find('[data-open-cart]')!.getAttribute('aria-label')).toBe('See the cart: 0 items');

    await click('[data-item="poke-ball"] [data-add]');
    await click('[data-item="poke-ball"] [data-more]');
    await click('[data-item="great-ball"] [data-add]');
    expect(text('[data-cart-badge]')).toBe('3');
    expect(find('[data-open-cart]')!.getAttribute('aria-label')).toBe('See the cart: 3 items');

    await click('[data-open-cart]');
    const heading = find('[data-cart] h2')!;
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll.mock.contexts[0]).toBe(heading);
  });

  it('fills the cart with buttons and typed quantities, with the total always in sight', async () => {
    const { click, type, find, text, lines } = await setup({}, 6000);

    await click('[data-item="poke-ball"] [data-add]');
    await click('[data-item="poke-ball"] [data-more]');
    expect(lines()).toEqual(['Poké Ball ✕ − + ₽400']);
    // The name has a row of its own, cut after two lines
    expect(find('[data-line-name]')!.classList).toContain('line-clamp-2');
    await type(find<HTMLInputElement>('[data-item="poke-ball"] [data-quantity]')!, '25');
    await click('[data-item="great-ball"] [data-add]');

    expect(text('[data-total]')).toBe('Total₽5,600');
    expect(text('[data-gifts]')).toBe('🎁 Gift: 2 × Premier Ball');
    expect(text('[data-after]')).toBe('Left after buying: ₽400');

    await click('[data-item="ultra-ball"] [data-add]');
    expect(text('[data-short]')).toBe('You do not have enough pokédollars for this cart.');
    expect(find<HTMLButtonElement>('[data-buy]')!.disabled).toBe(true);

    await click('[data-line="ultra-ball"] [data-remove-line]');
    await click('[data-line="poke-ball"] [data-less]');
    expect(TestBed.inject(CartStore).quantity('ball', 'poke-ball')).toBe(24);
    // Anything that is not a number goes back to what there was
    await type(find<HTMLInputElement>('[data-line="poke-ball"] [data-quantity]')!, 'many');
    expect(find<HTMLInputElement>('[data-line="poke-ball"] [data-quantity]')!.value).toBe('24');
    await type(find<HTMLInputElement>('[data-line="poke-ball"] [data-quantity]')!, '0');
    expect(lines()).toEqual(['Great Ball ✕ − + ₽600']);
  });

  it('adds more of what the trainer has from the inventory, also many at once', async () => {
    const { find, click, type, lines } = await setup({
      pokeballs: [{ id: 'dusk-ball', quantity: 2 }],
    });

    await click('[data-owned-ball="dusk-ball"] [data-add-more]');
    const units = find<HTMLInputElement>('[data-owned-ball="dusk-ball"] [data-more-units]')!;
    units.value = '12';
    await click('[data-owned-ball="dusk-ball"] [data-add-more]');

    expect(lines()).toEqual(['Dusk Ball ✕ − + ₽13,000']);
    expect(units.value).toBe('1');
    await type(units, '');
  });

  it('marks the card styles and characters already bought, and can hide them', async () => {
    const { click, shelf, text, find } = await setup({
      cosmetics: ['card-style:gold', 'trainer-sprite:brock'],
    });

    await click('[data-section="card"]');
    expect(shelf()).toEqual(['forest', 'gold']);
    expect(text('[data-item="gold"] [data-owned]')).toBe('✓ Yours');
    expect(find('[data-item="gold"] [data-add]')).toBeNull();
    expect(find<HTMLInputElement>('[data-only-not-owned]')!.checked).toBe(false);

    await click('[data-only-not-owned]');
    expect(shelf()).toEqual(['forest']);

    await click('[data-section="characters"]');
    expect(shelf()).not.toContain('brock');
    expect(shelf()).toContain('misty');
    await click('[data-item="misty"] [data-add]');
    expect(text('[data-item="misty"] [data-remove]')).toBe('✓ Cart');
    await click('[data-item="misty"] [data-remove]');
    expect(find('[data-item="misty"] [data-add]')).not.toBeNull();

    await click('[data-section="berries"]');
    expect(text('[data-no-berries]')).toBe('No berries on sale yet.');
  });

  it('says when every item of a section is already the trainer’s', async () => {
    const { click, text } = await setup({
      cosmetics: ['card-style:gold', 'card-style:forest'],
    });

    await click('[data-section="card"]');
    await click('[data-only-not-owned]');

    expect(text('[data-all-owned]')).toBe('You already have everything in this section.');
  });

  it('buys the whole cart at once and plays the purchase', async () => {
    const { fixture, http, click, text, lines, spend, find } = await setup();
    await click('[data-item="poke-ball"] [data-add]');
    await click('[data-section="card"]');
    await click('[data-item="forest"] [data-add]');

    await click('[data-buy]');
    expect(text('[data-buy]')).toBe('Buying...');
    const request = http.expectOne(CHECKOUT_URL);
    expect(request.request.body).toEqual({
      items: [
        { kind: 'ball', id: 'poke-ball', quantity: 1 },
        { kind: 'card-style', id: 'forest', quantity: 1 },
      ],
    });
    request.flush({
      charged: 2200,
      gifts: [{ id: 'premier-ball', quantity: 1 }],
      wallet: { pokedollars: 17800, shinyTokens: 0 },
      inventory: inventoryOf({ cosmetics: ['card-style:forest'] }),
    });
    await settle();
    await fixture.whenStable();

    expect(lines()).toEqual([]);
    expect(text('[data-status]')).toBe('Bought! ₽2,200 spent. 🎁 Gift: 1 × Premier Ball');
    expect(text('[data-item="forest"] [data-owned]')).toBe('✓ Yours');
    expect(spend).toHaveBeenCalledWith(find('[data-cart]'), 2200);
  });

  it('keeps the cart and says why when the server refuses the purchase', async () => {
    const { fixture, http, click, text, lines, spend } = await setup();
    await click('[data-item="poke-ball"] [data-add]');

    await click('[data-buy]');
    http
      .expectOne(CHECKOUT_URL)
      .flush({ error: 'no' }, { status: 402, statusText: 'Payment Required' });
    await settle();
    await fixture.whenStable();

    expect(text('[data-status]')).toBe('You do not have enough pokédollars for this cart.');
    expect(lines()).toHaveLength(1);
    expect(spend).not.toHaveBeenCalled();

    // A change to the cart clears the message
    await click('[data-line="poke-ball"] [data-more]');
    expect(text('[data-status]')).toBe('');
  });
});
