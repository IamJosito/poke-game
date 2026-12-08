import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Inventory } from '../models/inventory.model';
import { CHECKOUT_URL, INVENTORY_URL } from '../services/inventory.service';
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

  async function setup(
    inventory: Partial<Inventory> = {},
    pokedollars = 20000,
    queryParams: Record<string, string> = {},
  ) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
        },
      ],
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

  it('opens on the section a link asks for, and ignores the unknown ones', async () => {
    const card = await setup({}, 20000, { section: 'card' });
    expect(card.find('[data-section="card"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(card.shelf()).toContain('hologram');

    TestBed.resetTestingModule();
    const unknown = await setup({}, 20000, { section: 'nowhere' });
    expect(unknown.find('[data-section="pokeballs"]')!.getAttribute('aria-pressed')).toBe('true');
  });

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

  it('opens the cart and the inventory in a drawer from the title bar, with how many items it holds', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { click, find, text, fixture } = await setup({
      pokeballs: [{ id: 'poke-ball', quantity: 7 }],
    });
    const drawer = () => find<HTMLDialogElement>('[data-cart-drawer]');

    expect(find('app-screen header [data-open-cart]')).not.toBeNull();
    expect(find('[data-cart-badge]')).toBeNull();
    expect(find('[data-open-cart]')!.getAttribute('aria-label')).toBe('See the cart: 0 items');
    expect(find('[data-open-cart]')!.getAttribute('aria-expanded')).toBe('false');
    // Below lg the side panels are hidden, since the drawer has them
    expect(find('[data-side]')!.classList).toContain('hidden');
    expect(find('[data-side]')!.classList).toContain('lg:flex');
    expect(drawer()).toBeNull();

    await click('[data-item="poke-ball"] [data-add]');
    await click('[data-item="poke-ball"] [data-more]');
    await click('[data-item="great-ball"] [data-add]');
    expect(text('[data-cart-badge]')).toBe('3');
    expect(find('[data-open-cart]')!.getAttribute('aria-label')).toBe('See the cart: 3 items');

    await click('[data-open-cart]');
    expect(find('[data-open-cart]')!.getAttribute('aria-expanded')).toBe('true');
    expect(drawer()!.querySelectorAll('[data-line]').length).toBe(2);
    expect(drawer()!.querySelector('[data-owned-ball="poke-ball"]')).not.toBeNull();
    expect(drawer()!.querySelector('[data-buy]')).not.toBeNull();
    expect(snapshotHtml(drawer()!)).toMatchSnapshot();

    // What is changed in the drawer is the same cart
    (drawer()!.querySelector('[data-line="great-ball"] [data-remove-line]') as HTMLElement).click();
    await fixture.whenStable();
    expect(text('[data-cart-badge]')).toBe('2');

    // The close button slides it out and then removes it
    await click('[data-close-cart]');
    expect(drawer()!.classList).toContain('cart-drawer-leaving');
    vi.advanceTimersByTime(200);
    await fixture.whenStable();
    expect(drawer()).toBeNull();

    // A click on the backdrop, which is the dialog itself, and Escape close it as well
    await click('[data-open-cart]');
    drawer()!.click();
    await fixture.whenStable();
    expect(drawer()!.classList).toContain('cart-drawer-leaving');
    // Opening it again while it slides out keeps it
    await click('[data-open-cart]');
    vi.advanceTimersByTime(200);
    await fixture.whenStable();
    expect(drawer()!.classList).not.toContain('cart-drawer-leaving');
    // A click inside the drawer is not a click on the backdrop
    (drawer()!.querySelector('[data-cart]') as HTMLElement).click();
    await fixture.whenStable();
    expect(drawer()!.classList).not.toContain('cart-drawer-leaving');
    const cancel = new Event('cancel', { cancelable: true });
    drawer()!.dispatchEvent(cancel);
    await fixture.whenStable();
    expect(cancel.defaultPrevented).toBe(true);
    // A second Escape while it slides out changes nothing
    drawer()!.dispatchEvent(new Event('cancel', { cancelable: true }));
    vi.advanceTimersByTime(200);
    await fixture.whenStable();
    expect(drawer()).toBeNull();
    vi.useRealTimers();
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
      cosmetics: ['card-style:league-pass', 'trainer-sprite:brock'],
    });

    await click('[data-section="card"]');
    // The six designs, with their name and price; the classic one is free
    expect(shelf()).toEqual([
      'journal',
      'passport',
      'pixel',
      'league-pass',
      'hologram',
      'collector',
    ]);
    expect(text('[data-item="collector"]')).toContain('Collector');
    expect(text('[data-item="collector"]')).toContain('₽8,000');
    expect(text('[data-item="league-pass"] [data-owned]')).toBe('✓ Yours');
    expect(find('[data-item="league-pass"] [data-add]')).toBeNull();
    expect(find<HTMLInputElement>('[data-only-not-owned]')!.checked).toBe(false);

    await click('[data-only-not-owned]');
    expect(shelf()).toEqual(['journal', 'passport', 'pixel', 'hologram', 'collector']);

    await click('[data-section="characters"]');
    expect(shelf()).not.toContain('brock');
    expect(shelf()).toContain('misty');
    await click('[data-item="misty"] [data-add]');
    expect(text('[data-item="misty"] [data-remove]')).toBe('✓ Cart');
    await click('[data-item="misty"] [data-remove]');
    expect(find('[data-item="misty"] [data-add]')).not.toBeNull();
  });

  it('sells the 22 berries, by the unit like the balls', async () => {
    const { click, shelf, text, lines, find } = await setup();

    await click('[data-section="berries"]');

    expect(shelf()).toHaveLength(22);
    expect(shelf().slice(0, 5)).toEqual([
      'cheri-berry',
      'chesto-berry',
      'pecha-berry',
      'rawst-berry',
      'chilan-berry',
    ]);
    expect(text('[data-berry-rule]')).toBe(
      'Lasts 3 min in Story mode. Only one berry works at a time.',
    );
    expect(text('[data-item="rawst-berry"]')).toBe(
      'Rawst BerryShiny Pokémon: 1 in 50 instead of 1 in 100.₽2,000 Add',
    );
    expect(text('[data-item="occa-berry"] [data-berry-effect]')).toBe(
      'Fire-type Pokémon show up more often.',
    );
    expect(text('[data-item="pecha-berry"] [data-price]')).toBe('₽1,000');

    await click('[data-item="chilan-berry"] [data-add]');
    await click('[data-item="chilan-berry"] [data-more]');
    expect(lines()).toEqual(['Chilan Berry ✕ − + ₽1,200']);
    // Berries do not count for the gift ball
    expect(find('[data-gifts]')).toBeNull();
    expect(text('[data-total]')).toBe('Total₽1,200');
  });

  it('keeps the berries in the inventory and uses them from there', async () => {
    const { fixture, http, click, text, find, all, lines, element } = await setup({
      berries: [
        { id: 'cheri-berry', quantity: 2 },
        { id: 'occa-berry', quantity: 1 },
      ],
    });

    expect(all('[data-owned-berry]').map((row) => row.getAttribute('data-owned-berry'))).toEqual([
      'cheri-berry',
      'occa-berry',
    ]);
    expect(text('[data-owned-berry="cheri-berry"]')).toContain('Cheri Berry ×2');
    expect(find('[data-active-berry]')).toBeNull();

    await click('[data-owned-berry="cheri-berry"] [data-use-berry]');
    expect(
      find<HTMLButtonElement>('[data-owned-berry="occa-berry"] [data-use-berry]')!.disabled,
    ).toBe(true);
    const request = http.expectOne(`${INVENTORY_URL}/berries`);
    expect(request.request.body).toEqual({ berry: 'cheri-berry' });
    request.flush(
      inventoryOf({
        berries: [
          { id: 'cheri-berry', quantity: 1 },
          { id: 'occa-berry', quantity: 1 },
        ],
        activeBerry: { id: 'cheri-berry', endsAt: '2026-12-07T10:03:00Z', secondsLeft: 180 },
      }),
    );
    await settle();
    await fixture.whenStable();

    expect(text('[data-berry-status]')).toBe('Cheri Berry is working for 3 minutes!');
    expect(text('[data-owned-berry="cheri-berry"]')).toContain('Cheri Berry ×1');
    expect(text('[data-active-berry]')).toBe(
      'Cheri Berry is workingWild Pokémon run away less often.3:00',
    );
    expect(text('[data-berry-replaces]')).toBe('Using another berry replaces the one working.');
    expect(snapshotHtml(element.querySelector('[data-inventory]')!)).toMatchSnapshot();

    // More of a berry go to the cart from the inventory
    const units = find<HTMLInputElement>('[data-owned-berry="occa-berry"] [data-more-units]')!;
    units.value = '5';
    await click('[data-owned-berry="occa-berry"] [data-add-more]');
    expect(lines()).toEqual(['Occa Berry ✕ − + ₽3,000']);
  });

  it('says why a berry could not be used', async () => {
    const { fixture, http, click, text } = await setup({
      berries: [{ id: 'cheri-berry', quantity: 1 }],
    });

    await click('[data-owned-berry="cheri-berry"] [data-use-berry]');
    http
      .expectOne(`${INVENTORY_URL}/berries`)
      .flush({ error: 'none' }, { status: 409, statusText: 'Conflict' });
    await flushInventory(http, { berries: [] });
    await fixture.whenStable();

    expect(text('[data-berry-status]')).toBe('You have none of that berry left.');
    expect(text('[data-no-berries]')).toBe('You have no berries.');
  });

  it('says when every item of a section is already the trainer’s', async () => {
    const { click, text, find } = await setup({
      cosmetics: ['journal', 'passport', 'pixel', 'league-pass', 'hologram', 'collector'].map(
        (id) => `card-style:${id}`,
      ),
    });

    await click('[data-section="card"]');
    await click('[data-only-not-owned]');

    expect(text('[data-all-owned] [data-empty-state]')).toBe(
      '✓All yoursYou already have everything in this section. Show everything',
    );

    await click('[data-all-owned] button');

    expect(find('[data-all-owned]')).toBeNull();
    expect(find('[data-item="league-pass"] [data-owned]')).not.toBeNull();
  });

  it('buys the whole cart at once and plays the purchase', async () => {
    const { fixture, http, click, text, lines, spend, find } = await setup();
    await click('[data-item="poke-ball"] [data-add]');
    await click('[data-section="card"]');
    await click('[data-item="journal"] [data-add]');

    await click('[data-buy]');
    expect(text('[data-buy]')).toBe('Buying...');
    const request = http.expectOne(CHECKOUT_URL);
    expect(request.request.body).toEqual({
      items: [
        { kind: 'ball', id: 'poke-ball', quantity: 1 },
        { kind: 'card-style', id: 'journal', quantity: 1 },
      ],
    });
    request.flush({
      charged: 2200,
      gifts: [{ id: 'premier-ball', quantity: 1 }],
      wallet: { pokedollars: 17800, shinyTokens: 0 },
      inventory: inventoryOf({ cosmetics: ['card-style:journal'] }),
    });
    await settle();
    await fixture.whenStable();

    expect(lines()).toEqual([]);
    expect(text('[data-status]')).toBe('Bought! ₽2,200 spent. 🎁 Gift: 1 × Premier Ball');
    expect(text('[data-item="journal"] [data-owned]')).toBe('✓ Yours');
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
