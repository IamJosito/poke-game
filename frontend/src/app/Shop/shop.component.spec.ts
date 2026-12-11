import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Inventory } from '../models/inventory.model';
import { CHECKOUT_URL, INVENTORY_URL } from '../services/inventory.service';
import { TRAINER_URL } from '../services/trainer.service';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { capturesOf } from '../testing/captures';
import { pokemonListResponse } from '../testing/pokemon';
import { WALLET_URL } from '../services/wallet.service';
import { MoneyEffectsService } from '../shared/Wallet/money-effects.service';
import { snapshotHtml } from '../testing/html';
import { flushInventory, inventoryOf, settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { User } from '../models/auth.model';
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
    user: Partial<User> = {},
  ) {
    storeSession({ ...ASH_SESSION, user: { ...ASH_SESSION.user, ...user } });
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
    // The small copies of the designs show the captures of the player, as the card does
    http.match(CAPTURES_URL).forEach((request) => request.flush(capturesOf([1])));
    http
      .match(FIRST_GENERATION_URL)
      .forEach((request) => request.flush(pokemonListResponse('bulbasaur')));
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
    expect(text('[data-short]')).toBe('Not enough money: ₽400 short.');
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
    expect(text('[data-item="league-pass"] [data-price]')).toBe('Yours');
    expect(text('[data-item="league-pass"] [data-state]')).toBe('Use');
    expect(text('[data-item="collector"] [data-state]')).toBe('Add');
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
    expect(find('[data-item="league-pass"] [data-state="use"]')).not.toBeNull();
  });

  it('buys the whole cart at once and plays the purchase', async () => {
    const { fixture, http, click, text, lines, spend, find } = await setup();
    await click('[data-item="poke-ball"] [data-add]');
    await click('[data-section="card"]');
    await click('[data-item="journal"] [data-state="add"]');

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
    expect(text('[data-status]')).toBe(
      'Bought! ₽2,200 spent. 🎁 Gift: 1 × Premier Ball Press “Use” on whatever you want to wear.',
    );
    expect(text('[data-item="journal"] [data-price]')).toBe('Yours');
    expect(text('[data-item="journal"] [data-state]')).toBe('Use');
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

  describe('the most units of an item', () => {
    it('says the trainer is at the maximum, and sells only what still fits', async () => {
      const { element, find, text, click, type, lines } = await setup({
        pokeballs: [
          { id: 'poke-ball', quantity: 999 },
          { id: 'great-ball', quantity: 996 },
          { id: 'premier-ball', quantity: 999 },
        ],
        berries: [{ id: 'cheri-berry', quantity: 999 }],
      });

      expect(text('[data-item="poke-ball"] [data-have-max]')).toBe('You have 999');
      expect(find<HTMLButtonElement>('[data-item="poke-ball"] [data-at-max]')!.disabled).toBe(true);
      expect(find('[data-item="poke-ball"] [data-add]')).toBeNull();
      expect(text('[data-item="great-ball"] [data-fits]')).toBe(
        'Maximum: you have 996 and only 3 more fit',
      );
      expect(text('[data-owned-ball="poke-ball"] [data-maxed]')).toBe('Maximum');
      expect(find('[data-owned-ball="poke-ball"] [data-add-more]')).toBeNull();
      expect(text('[data-owned-berry="cheri-berry"] [data-maxed]')).toBe('Maximum');
      expect(snapshotHtml(find('[data-item="poke-ball"]')!)).toMatchSnapshot();

      await click('[data-item="great-ball"] [data-add]');
      await type(find<HTMLInputElement>('[data-line="great-ball"] [data-quantity]')!, '50');
      expect(TestBed.inject(CartStore).quantity('ball', 'great-ball')).toBe(3);
      expect(text('[data-line-fits]')).toBe('Maximum: you have 996 and only 3 more fit');
      expect(lines()).toEqual([expect.stringContaining('Great Ball')]);

      // Ten balls bring a Premier Ball, which does not fit either
      await click('[data-item="net-ball"] [data-add]');
      await type(find<HTMLInputElement>('[data-line="net-ball"] [data-quantity]')!, '7');
      expect(text('[data-gift-no-room]')).toBe(
        'The gift Premier Ball does not fit: you already have 999',
      );
      expect(element.querySelector('[data-gift-no-room]')).not.toBeNull();
    });

    it('buys nothing when the inventory filled up meanwhile, and fits the cart to it', async () => {
      const { fixture, http, click, text, type, find } = await setup({
        pokeballs: [{ id: 'great-ball', quantity: 990 }],
      });
      await click('[data-item="great-ball"] [data-add]');
      await type(find<HTMLInputElement>('[data-line="great-ball"] [data-quantity]')!, '9');
      await click('[data-item="poke-ball"] [data-add]');

      await click('[data-buy]');
      http
        .expectOne(CHECKOUT_URL)
        .flush({ code: 'ITEM_LIMIT' }, { status: 409, statusText: 'Conflict' });
      await flushInventory(http, { pokeballs: [{ id: 'great-ball', quantity: 995 }] });
      await settle();
      await fixture.whenStable();

      expect(text('[data-status]')).toBe('Nothing was bought: check the quantities');
      const cart = TestBed.inject(CartStore);
      expect(cart.quantity('ball', 'great-ball')).toBe(4);
      expect(cart.quantity('ball', 'poke-ball')).toBe(1);
    });
  });

  describe('card designs', () => {
    afterEach(() => document.body.replaceChildren());

    it('draws each design with its own component, small and hidden from screen readers', async () => {
      const { click, all, find, element } = await setup();
      await click('[data-section="card"]');

      const thumbnails = all('[data-item] app-card-thumbnail');
      expect(thumbnails).toHaveLength(6);
      expect(
        thumbnails.every((thumbnail) => thumbnail.getAttribute('aria-hidden') === 'true'),
      ).toBe(true);
      expect(find('[data-item="pixel"] app-card-thumbnail [data-layout="pixel"]')).not.toBeNull();
      // Wearing the classic one, there is no design in use to see
      expect(find('[data-design-in-use]')).toBeNull();
      expect(snapshotHtml(element.querySelector('section')!)).toMatchSnapshot();
    });

    it('puts a design in the cart and takes it out with the same button', async () => {
      const { click, text, lines, find } = await setup();
      await click('[data-section="card"]');

      await click('[data-item="hologram"] [data-state="add"]');
      expect(text('[data-item="hologram"] [data-state]')).toBe('In the cart ✓');
      expect(find('[data-item="hologram"]')!.classList).toContain('shop-item--in-cart');
      expect(lines()).toEqual(['Hologram ✕ ₽6,000']);

      await click('[data-item="hologram"] [data-state="inCart"]');
      expect(lines()).toEqual([]);
    });

    it('wears a design bought, says which one is in use and lists those the trainer has', async () => {
      const { http, click, text, find, fixture } = await setup({
        cosmetics: ['card-style:passport', 'card-style:hologram'],
      });
      await click('[data-section="card"]');
      expect(text('[data-owned-design="classic"]')).toBe('Classic (included)In use ✓');
      expect(text('[data-owned-design="passport"]')).toBe('Passport Use');

      await click('[data-item="hologram"] [data-state="use"]');
      const request = http.expectOne(TRAINER_URL);
      expect(request.request.body).toEqual({ cardStyle: 'hologram' });
      request.flush({ ...ASH_SESSION.user, cardStyle: 'hologram' });
      await settle();
      await fixture.whenStable();

      expect(text('[data-item="hologram"] [data-state]')).toBe('In use ✓');
      expect(find<HTMLButtonElement>('[data-item="hologram"] [data-state]')!.disabled).toBe(true);
      expect(text('[data-design-in-use]')).toBe('Design in use: Hologram See my card');
      expect(text('[data-owned-design="hologram"]')).toBe('HologramIn use ✓');
      expect(text('[data-owned-design="classic"]')).toBe('Classic (included) Use');

      // Back to the classic one from the panel
      await click('[data-owned-design="classic"] [data-use-design]');
      expect(http.expectOne(TRAINER_URL).request.body).toEqual({ cardStyle: 'classic' });
    });

    it('opens the card worn, or the one tried in the mode of the shop', async () => {
      const { http, click, find, fixture } = await setup(
        { cosmetics: ['card-style:pixel'] },
        20000,
        {},
        {
          cardStyle: 'pixel',
        },
      );
      await click('[data-section="card"]');

      // The card asks for the dates of the captures, once
      find('[data-see-card]')!.click();
      TestBed.tick();
      http.expectOne(COPIES_URL).flush({ copies: [], boxSize: 30 });
      await fixture.whenStable();
      expect(find('app-trainer-card [data-style="pixel"]')).not.toBeNull();
      expect(find('app-trainer-card [data-shop-action]')).toBeNull();
      await click('[data-testid="close-card"]');
      expect(find('app-trainer-card')).toBeNull();

      await click('[data-item="collector"] [data-try]');
      await fixture.whenStable();
      expect(find('app-trainer-card [data-style="collector"]')).not.toBeNull();
      expect(find('app-trainer-card [data-shop-action="add"]')).not.toBeNull();
    });

    it('also hides the designs the trainer has', async () => {
      const { click, shelf } = await setup({ cosmetics: ['card-style:journal'] });
      await click('[data-section="card"]');
      await click('[data-only-not-owned]');

      expect(shelf()).not.toContain('journal');
      expect(shelf()).toHaveLength(5);
    });
  });

  describe('themes', () => {
    afterEach(() => document.documentElement.removeAttribute('data-theme'));

    it('sells the six themes with their colours, and Kanto is everybody’s', async () => {
      const { click, shelf, text, find, element } = await setup({}, 20000, { section: 'themes' });

      expect(shelf()).toEqual(['kanto', 'lavender', 'forest', 'cerulean', 'cinnabar', 'league']);
      expect(text('[data-item="kanto"] [data-price]')).toBe('Yours');
      expect(text('[data-item="kanto"] [data-state]')).toBe('In use ✓');
      expect(text('[data-item="league"]')).toContain('Pokémon League');
      expect(text('[data-item="league"] [data-price]')).toBe('₽10,000');
      expect(find('[data-item="league"] [data-theme-swatch]')!.getAttribute('data-theme')).toBe(
        'league',
      );
      expect(snapshotHtml(element.querySelector('section')!)).toMatchSnapshot();

      await click('[data-only-not-owned]');
      expect(shelf()).not.toContain('kanto');
    });

    it('tries a theme on the whole app without saving it, until it is stopped', async () => {
      const { http, click, text, find, fixture } = await setup({}, 20000, { section: 'themes' });
      const root = document.documentElement;
      expect(root.getAttribute('data-theme')).toBe('kanto');

      await click('[data-item="cinnabar"] [data-try]');
      expect(root.getAttribute('data-theme')).toBe('cinnabar');
      expect(text('[data-trying]')).toContain('Trying: Cinnabar Island');
      http.expectNone(TRAINER_URL);

      // The same button as on the shelf puts it in the cart
      await click('[data-trying-action]');
      expect(text('[data-item="cinnabar"] [data-state]')).toBe('In the cart ✓');

      await click('[data-stop-trying]');
      expect(root.getAttribute('data-theme')).toBe('kanto');
      expect(find('[data-trying]')).toBeNull();

      // Leaving the shop takes the tried theme away too
      await click('[data-item="league"] [data-try]');
      fixture.destroy();
      TestBed.tick();
      expect(root.getAttribute('data-theme')).toBe('kanto');
    });

    it('wears a theme bought, which is on the app at once', async () => {
      const { http, click, text, fixture } = await setup({ cosmetics: ['theme:league'] }, 20000, {
        section: 'themes',
      });

      await click('[data-item="league"] [data-try]');
      await click('[data-item="league"] [data-state="use"]');
      const request = http.expectOne(TRAINER_URL);
      expect(request.request.body).toEqual({ theme: 'league' });
      request.flush({ ...ASH_SESSION.user, theme: 'league' });
      await settle();
      await fixture.whenStable();

      expect(document.documentElement.getAttribute('data-theme')).toBe('league');
      expect(text('[data-item="league"] [data-state]')).toBe('In use ✓');
      expect(text('[data-item="kanto"] [data-state]')).toBe('Use');
    });

    it('says when a theme could not be worn', async () => {
      const { http, click, text, fixture } = await setup({ cosmetics: ['theme:forest'] }, 20000, {
        section: 'themes',
      });

      await click('[data-item="forest"] [data-state="use"]');
      http.expectOne(TRAINER_URL).flush({ error: 'no' }, { status: 403, statusText: 'Forbidden' });
      await settle();
      await fixture.whenStable();

      expect(text('[data-wear-error]')).not.toBe('');
      expect(document.documentElement.getAttribute('data-theme')).toBe('kanto');
    });
  });
});
