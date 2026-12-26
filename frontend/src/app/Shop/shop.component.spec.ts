import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Inventory } from '../models/inventory.model';
import { CHECKOUT_URL, INVENTORY_URL } from '../services/inventory.service';
import { SessionStorageService } from '../services/session-storage.service';
import { TRAINER_URL } from '../services/trainer.service';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { PRICES_URL } from '../services/price.service';
import { ChangedPrice } from '../models/price.model';
import { PriceStore } from '../store/price.store';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { capturesOf } from '../testing/captures';
import { pokemonListResponse } from '../testing/pokemon';
import { WALLET_URL } from '../services/wallet.service';
import { MoneyEffectsService } from '../shared/Wallet/money-effects.service';
import { flushEffects } from '../testing/effects';
import { snapshotHtml } from '../testing/html';
import { flushGuestInventory, flushInventory, inventoryOf, settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { User } from '../models/auth.model';
import { SoundService } from '../sound/sound.service';
import { CartStore } from './cart.store';
import { CALM_MOTION } from '../shared/reduced-motion';
import { PAID_MS, PAID_STEP_MS, ShopComponent } from './shop.component';
import { loadHeldItems } from '../catalog/held-items';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { AuthStore } from '../store/auth.store';
import { flushHeldItems } from '../testing/held-items';
import { copyOf } from '../testing/captures';

describe('ShopComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(
    inventory: Partial<Inventory> = {},
    pokedollars = 20000,
    queryParams: Record<string, string> = {},
    user: Partial<User> = {},
    prices: ChangedPrice[] = [],
  ) {
    storeSession({ ...ASH_SESSION, user: { ...ASH_SESSION.user, ...user } });
    await loadHeldItems();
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
    /** What the server says the trainer has to hold, asked for in some sections and after buying */
    const held = { copies: [copyOf({ id: 1, heldItem: 'magnet' })], bag: {} };
    const answerHeld = async () => {
      TestBed.tick();
      await settle();
      flushHeldItems(http, held.copies, held.bag);
      await settle();
    };
    // The small copies of the designs show the captures of the player, as the card does
    http.match(CAPTURES_URL).forEach((request) => request.flush(capturesOf([1])));
    http
      .match(FIRST_GENERATION_URL)
      .forEach((request) => request.flush(pokemonListResponse('bulbasaur')));
    http.expectOne(PRICES_URL).flush({ prices });
    await flushInventory(http, inventory);
    await answerHeld();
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
      await answerHeld();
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
    return {
      fixture,
      http,
      element,
      find,
      all,
      text,
      click,
      type,
      shelf,
      lines,
      spend,
      held,
      answerHeld,
    };
  }

  it('has its nine sections in a row that scrolls', async () => {
    const { all, find } = await setup({}, 20000, { section: 'themes' });

    expect(all('[data-section]').map((chip) => chip.dataset['section'])).toEqual([
      'pokeballs',
      'berries',
      'objects',
      'pickaxes',
      'card',
      'themes',
      'characters',
      'effects',
      'music',
    ]);
    // The open one stays in sight while the others scroll
    expect(find('[data-section="themes"]')!.classList).toContain('sticky');
  });

  it('opens on the section a link asks for, and ignores the unknown ones', async () => {
    const card = await setup({}, 20000, { section: 'card' });
    expect(card.find('[data-section="card"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(card.shelf()).toContain('hologram');

    TestBed.resetTestingModule();
    const unknown = await setup({}, 20000, { section: 'nowhere' });
    expect(unknown.find('[data-section="pokeballs"]')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('sells the Poké Balls of the catalog, without telling what the trainer has', async () => {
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
    // What is owned is only told in the bag
    expect(find('[data-inventory]')).toBeNull();
    expect(find('[data-your-designs]')).toBeNull();
    expect(text('[data-item="poke-ball"]')).not.toContain('7');
    expect(snapshotHtml(element.querySelector('main')!)).toMatchSnapshot();
  });

  it('opens the cart in a dialog from the bar at the bottom, with what it holds', async () => {
    const { click, find, text, fixture } = await setup({
      pokeballs: [{ id: 'poke-ball', quantity: 7 }],
    });
    const dialog = () => find<HTMLDialogElement>('[data-cart-drawer]');
    const bar = () => text('[data-open-cart]');

    expect(bar()).toBe('See cart');
    expect(find('[data-open-cart]')!.getAttribute('aria-expanded')).toBe('false');
    // Below lg the cart beside the shelves is hidden, since the dialog has it
    expect(find('[data-side]')!.classList).toContain('lg:block');
    expect(dialog()).toBeNull();

    await click('[data-item="poke-ball"] [data-add]');
    await click('[data-item="poke-ball"] [data-more]');
    await click('[data-item="great-ball"] [data-add]');
    expect(text('app-screen')).toContain('Cart · 3 items');

    await click('[data-open-cart]');
    expect(dialog()!.querySelectorAll('[data-line]').length).toBe(2);
    expect(snapshotHtml(dialog()!)).toMatchSnapshot();

    // What is changed in the dialog is the same cart
    (dialog()!.querySelector('[data-line="great-ball"] [data-remove-line]') as HTMLElement).click();
    await fixture.whenStable();
    expect(text('app-screen')).toContain('Cart · 2 items');

    // A click inside it is not one on the backdrop
    (dialog()!.querySelector('[data-cart]') as HTMLElement).click();
    await fixture.whenStable();
    expect(dialog()).not.toBeNull();

    await click('[data-close-cart]');
    expect(dialog()).toBeNull();

    // A click on the backdrop, which is the dialog itself, and Escape close it as well
    await click('[data-open-cart]');
    dialog()!.click();
    await fixture.whenStable();
    expect(dialog()).toBeNull();
    await click('[data-open-cart]');
    const cancel = new Event('cancel', { cancelable: true });
    dialog()!.dispatchEvent(cancel);
    await fixture.whenStable();
    expect(cancel.defaultPrevented).toBe(true);
    expect(dialog()).toBeNull();
  });

  it('fills the cart with buttons and typed quantities, with the total always in sight', async () => {
    const { click, type, find, text, lines } = await setup({}, 6000);

    await click('[data-item="poke-ball"] [data-add]');
    await click('[data-item="poke-ball"] [data-more]');
    expect(lines()).toEqual(['Poké Ball ×2₽400']);
    await type(find<HTMLInputElement>('[data-item="poke-ball"] [data-quantity]')!, '25');
    await click('[data-item="great-ball"] [data-add]');

    expect(text('[data-total]')).toBe('Total₽5,600');
    expect(text('[data-gifts]')).toBe('Gift: 2 × Premier Ball');
    expect(text('[data-after]')).toBe('You will have left₽400');

    await click('[data-item="ultra-ball"] [data-add]');
    expect(text('[data-short]')).toBe('Not enough money: ₽400 short.');
    expect(find<HTMLButtonElement>('[data-buy]')!.disabled).toBe(true);

    await click('[data-line="ultra-ball"] [data-remove-line]');
    await click('[data-item="poke-ball"] [data-less]');
    expect(TestBed.inject(CartStore).quantity('ball', 'poke-ball')).toBe(24);
    // Anything that is not a number goes back to what there was
    await type(find<HTMLInputElement>('[data-item="poke-ball"] [data-quantity]')!, 'many');
    expect(find<HTMLInputElement>('[data-item="poke-ball"] [data-quantity]')!.value).toBe('24');
    await type(find<HTMLInputElement>('[data-item="poke-ball"] [data-quantity]')!, '0');
    expect(lines()).toEqual(['Great Ball ×1₽600']);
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
    expect(text('[data-item="misty"] [data-remove]')).toBe('In the cart');
    await click('[data-item="misty"] [data-remove]');
    expect(find('[data-item="misty"] [data-add]')).not.toBeNull();
  });

  it('sells the berries by the unit like the balls, those that only work in battle apart', async () => {
    const { click, shelf, text, lines, find } = await setup();

    await click('[data-section="berries"]');

    // The 22 of the captures and the 25 new ones
    expect(shelf()).toHaveLength(47);
    expect(shelf()[22]).toBe('aspear-berry');
    expect(text('[data-group="shop.battleBerries"]')).toBe(
      'Only for battle A Pokémon holds them and they are used up in battle. Equip them from the Bag.',
    );
    expect(text('[data-item="sitrus-berry"]')).toBe(
      'Sitrus Berry Heals 1/4 of its HP at half HP or less. ₽1,500 Add',
    );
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
      'Rawst Berry Shiny Pokémon: 1 in 50 instead of 1 in 100. ₽2,000 Add',
    );
    expect(text('[data-item="occa-berry"] [data-berry-effect]')).toBe(
      'Fire-type Pokémon show up more often.',
    );
    expect(text('[data-item="pecha-berry"] [data-price]')).toBe('₽1,000');

    await click('[data-item="chilan-berry"] [data-add]');
    await click('[data-item="chilan-berry"] [data-more]');
    expect(lines()).toEqual(['Chilan Berry ×2₽1,200']);
    // Berries do not count for the gift ball
    expect(find('[data-gifts]')).toBeNull();
    expect(text('[data-total]')).toBe('Total₽1,200');
  });

  describe('the items to hold', () => {
    function objects(phone = false) {
      if (phone) {
        TestBed.overrideProvider(PHONE_SCREEN, { useValue: () => true });
      }
      return setup({}, 20000, { section: 'objects' });
    }

    it('buys one, which is owned at once and cannot be bought again', async () => {
      const { answerHeld, click, find, held, http, lines, text, fixture } = await objects();

      // Owned as well while a Pokémon holds it
      expect(find('[data-item="magnet"] [data-owned]')).not.toBeNull();
      await click('[data-item="charcoal"] [data-state="add"]');
      expect(lines()).toEqual(['Charcoal ₽4,000']);
      expect(text('[data-item="charcoal"] [data-state="inCart"]')).toBe('In the cart');

      find('[data-buy]')!.click();
      await settle();
      const request = http.expectOne(CHECKOUT_URL);
      expect(request.request.body).toEqual({
        items: [{ kind: 'held-item', id: 'charcoal', quantity: 1 }],
        total: 4000,
      });
      held.bag = { charcoal: 1 };
      request.flush({
        charged: 4000,
        gifts: [],
        wallet: { pokedollars: 16000, shinyTokens: 0 },
        inventory: inventoryOf(),
      });
      await answerHeld();
      await fixture.whenStable();

      expect(find('[data-item="charcoal"] [data-owned]')).not.toBeNull();
      expect(TestBed.inject(CartStore).lines()).toEqual([]);
    });

    it('takes out of the cart what was got meanwhile', async () => {
      const { answerHeld, click, find, held, http, fixture, lines, text } = await objects();
      await click('[data-item="charcoal"] [data-state="add"]');
      find('[data-buy]')!.click();
      await settle();
      held.bag = { charcoal: 1 };
      http.expectOne(CHECKOUT_URL).flush(null, { status: 409, statusText: 'Conflict' });
      await answerHeld();
      await fixture.whenStable();

      expect(lines()).toEqual([]);
      expect(text('[data-status]')).toBe('Something in the cart is already yours.');
    });

    it('leaves the cart with the session', async () => {
      const { click, fixture, http } = await objects();
      await click('[data-item="charcoal"] [data-state="add"]');
      await click('[data-section="pokeballs"]');
      await click('[data-item="poke-ball"] [data-add]');

      TestBed.inject(SessionStorageService).clear();
      TestBed.tick();
      await flushGuestInventory(http);
      await fixture.whenStable();

      expect(TestBed.inject(AuthStore).isLoggedIn()).toBe(false);
      expect(TestBed.inject(CartStore).lines()).toEqual([
        { kind: 'ball', id: 'poke-ball', quantity: 1 },
      ]);
      await click('[data-section="berries"]');
      const locked = '[data-item="sitrus-berry"] [data-needs-account]';
      expect(fixture.nativeElement.querySelector(locked).disabled).toBe(true);
      expect(
        fixture.nativeElement.querySelector('[data-item="cheri-berry"] [data-add]'),
      ).not.toBeNull();
    });

    it('has the sections in pages on phones', async () => {
      const { all, click, find } = await objects(true);
      const sections = () => all('[data-section]').map((chip) => chip.dataset['section']);

      expect(sections()).toEqual(['pokeballs', 'berries', 'objects']);
      await click('[data-turn-sections]');
      expect(sections()).toEqual(['pickaxes', 'card', 'themes']);
      expect(find('[data-section="pickaxes"]')!.getAttribute('aria-pressed')).toBe('true');
      await click('[data-turn-sections]');
      expect(sections()).toEqual(['characters', 'effects', 'music']);
      await click('[data-turn-sections]');
      expect(sections()).toEqual(['pokeballs', 'berries', 'objects']);
    });
  });

  it('says when every item of a section is already the trainer’s', async () => {
    const { click, text, find } = await setup({
      cosmetics: ['journal', 'passport', 'pixel', 'league-pass', 'hologram', 'collector'].map(
        (id) => `card-style:${id}`,
      ),
    });

    await click('[data-section="card"]');
    await click('[data-only-not-owned]');

    expect(text('[data-all-owned]')).toBe(
      'All yours You already have everything in this section. Show everything',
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
      total: 2200,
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
      'Bought! ₽2,200 spent. Gift: 1 × Premier Ball Press “Use” on whatever you want to wear.',
    );
    expect(text('[data-item="journal"] [data-price]')).toBe('Yours');
    expect(text('[data-item="journal"] [data-state]')).toBe('Use');
    expect(spend).toHaveBeenCalledWith(find('[data-cart]'), 2200);
  });

  it('sends off what was paid while the coins fly, and at once with calm motion', async () => {
    const calm = vi.fn(() => false);
    TestBed.overrideProvider(CALM_MOTION, { useValue: calm });
    const { fixture, http, click, all, lines, find } = await setup();
    const buy = async () => {
      await click('[data-item="poke-ball"] [data-add]');
      await click('[data-buy]');
      http.expectOne(CHECKOUT_URL).flush({
        charged: 200,
        gifts: [],
        wallet: { pokedollars: 19800, shinyTokens: 0 },
        inventory: inventoryOf({}),
      });
      await settle();
      await fixture.whenStable();
    };
    const paid = () => all('[data-paid]').map((line) => line.textContent!.trim());

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await buy();
    expect(paid()).toEqual(['Poké Ball']);
    expect(lines()).toEqual([]);
    vi.advanceTimersByTime(PAID_MS + PAID_STEP_MS);
    vi.useRealTimers();
    await fixture.whenStable();
    expect(paid()).toEqual([]);
    expect(find('[data-cart]')!.textContent).toContain('empty');

    calm.mockReturnValue(true);
    await buy();
    expect(paid()).toEqual([]);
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
    await click('[data-item="poke-ball"] [data-more]');
    expect(text('[data-status]')).toBe('');
  });

  it('sells at the prices of the server, and changes them without reloading', async () => {
    const { fixture, http, click, text } = await setup({}, 20000, {}, {}, [
      { kind: 'ball', id: 'poke-ball', price: 250 },
    ]);
    expect(text('[data-item="poke-ball"] [data-price]')).toBe('₽250');
    await click('[data-item="poke-ball"] [data-add]');
    expect(text('[data-total]')).toBe('Total₽250');

    TestBed.inject(PriceStore).refresh();
    http.expectOne(PRICES_URL).flush({ prices: [{ kind: 'ball', id: 'poke-ball', price: 300 }] });
    await settle();
    await fixture.whenStable();

    expect(text('[data-item="poke-ball"] [data-price]')).toBe('₽300');
    expect(text('[data-total]')).toBe('Total₽300');
  });

  it('shows the new total when the prices changed, to be confirmed again', async () => {
    const { fixture, http, click, text, lines, find, spend } = await setup();
    await click('[data-item="poke-ball"] [data-add]');

    await click('[data-buy]');
    http
      .expectOne(CHECKOUT_URL)
      .flush({ code: 'PRICE_CHANGED' }, { status: 409, statusText: 'Conflict' });
    await settle();
    http.expectOne(PRICES_URL).flush({ prices: [{ kind: 'ball', id: 'poke-ball', price: 333 }] });
    await settle();
    await fixture.whenStable();

    expect(text('[data-status]')).toBe(
      'The prices have changed and nothing was charged. Check the total and buy again.',
    );
    expect(text('[data-total]')).toBe('Total₽333');
    expect(lines()).toHaveLength(1);
    expect(find<HTMLButtonElement>('[data-buy]')!.disabled).toBe(false);
    expect(spend).not.toHaveBeenCalled();
  });

  describe('the most units of an item', () => {
    it('says when no more fit, and sells only what still does', async () => {
      const { element, find, text, click, type, lines } = await setup({
        pokeballs: [
          { id: 'poke-ball', quantity: 999 },
          { id: 'great-ball', quantity: 996 },
          { id: 'premier-ball', quantity: 999 },
        ],
        berries: [{ id: 'cheri-berry', quantity: 999 }],
      });

      expect(text('[data-item="poke-ball"] [data-have-max]')).toBe('No room for more');
      expect(find<HTMLButtonElement>('[data-item="poke-ball"] [data-at-max]')!.disabled).toBe(true);
      expect(find('[data-item="poke-ball"] [data-add]')).toBeNull();
      expect(text('[data-item="great-ball"] [data-fits]')).toBe('Only 3 more fit');
      expect(snapshotHtml(find('[data-item="poke-ball"]')!)).toMatchSnapshot();

      await click('[data-item="great-ball"] [data-add]');
      await type(find<HTMLInputElement>('[data-item="great-ball"] [data-quantity]')!, '50');
      expect(TestBed.inject(CartStore).quantity('ball', 'great-ball')).toBe(3);
      expect(text('[data-item="great-ball"] [data-fits]')).toBe('Only 3 more fit');
      expect(lines()).toEqual([expect.stringContaining('Great Ball')]);

      // Ten balls bring a Premier Ball, which does not fit either
      await click('[data-item="net-ball"] [data-add]');
      await type(find<HTMLInputElement>('[data-item="net-ball"] [data-quantity]')!, '7');
      expect(text('[data-gift-no-room]')).toBe('The gift Premier Ball does not fit');
      expect(element.querySelector('[data-gift-no-room]')).not.toBeNull();
    });

    it('buys nothing when the inventory filled up meanwhile, and fits the cart to it', async () => {
      const { fixture, http, click, text, type, find } = await setup({
        pokeballs: [{ id: 'great-ball', quantity: 990 }],
      });
      await click('[data-item="great-ball"] [data-add]');
      await type(find<HTMLInputElement>('[data-item="great-ball"] [data-quantity]')!, '9');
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

  describe('throw effects', () => {
    it('sells the effects from their own section, with the preview on top', async () => {
      const { http, find, all } = await setup({}, 20000, { section: 'effects' });
      await flushEffects(http, ['poke-ball']);

      expect(find('[data-section="effects"]')!.getAttribute('aria-pressed')).toBe('true');
      expect(all('[data-item]')).toHaveLength(38);
      expect(find('[data-effect-title]')!.textContent).toContain('Poké Ball effect');
    });

    it('buys an effect with the cart, once, and asks for the effects again', async () => {
      const { fixture, http, click, text, lines } = await setup({}, 20000, { section: 'effects' });
      await flushEffects(http, ['poke-ball']);

      await click('[data-item="ultra-ball"] [data-state="add"]');
      expect(lines()).toEqual(
        expect.arrayContaining([expect.stringContaining('Ultra Ball effect')]),
      );
      expect(text('[data-total]')).toContain('15,000');
      await click('[data-buy]');
      const request = http.expectOne(CHECKOUT_URL);
      expect(request.request.body).toEqual({
        items: [{ kind: 'effect', id: 'ultra-ball', quantity: 1 }],
        total: 15000,
      });
      request.flush({
        charged: 15000,
        gifts: [],
        wallet: { pokedollars: 5000, shinyTokens: 0 },
        inventory: inventoryOf(),
      });
      await settle();
      await flushEffects(http, ['poke-ball', 'ultra-ball']);
      await fixture.whenStable();

      expect(lines()).toEqual([]);
      expect(text('[data-item="ultra-ball"] [data-state]')).toBe('Yours');
    });
  });

  describe('music', () => {
    it('sells a pack with the cart without wearing it, and wears it when asked', async () => {
      const { fixture, http, click, text, lines, find } = await setup({}, 20000, {
        section: 'music',
      });
      await click('[data-pack="calma"] [data-state="add"]');
      expect(lines()).toEqual(['Calm ₽5,000']);
      await click('[data-buy]');
      const request = http.expectOne(CHECKOUT_URL);
      expect(request.request.body).toEqual({
        items: [{ kind: 'soundStyle', id: 'calma', quantity: 1 }],
        total: 5000,
      });
      request.flush({
        charged: 5000,
        gifts: [],
        wallet: { pokedollars: 15000, shinyTokens: 0 },
        inventory: inventoryOf({ cosmetics: ['soundStyle:calma'] }),
      });
      await settle();
      await fixture.whenStable();
      http.expectNone(TRAINER_URL);
      expect(text('[data-status]')).toContain('Press “Use”');

      await click('[data-pack="calma"] [data-listen]');
      await click('[data-pack="calma"] [data-state="use"]');
      const worn = http.expectOne(TRAINER_URL);
      expect(worn.request.body).toEqual({ soundStyle: 'calma' });
      worn.flush({ ...ASH_SESSION.user, soundStyle: 'calma' });
      await settle();
      await fixture.whenStable();

      expect(TestBed.inject(SoundService).listening()).toBeNull();
      expect(find<HTMLButtonElement>('[data-pack="calma"] [data-state="inUse"]')!.disabled).toBe(
        true,
      );
    });
  });

  describe('card designs', () => {
    afterEach(() => document.body.replaceChildren());

    it('draws the miniature of each design, hidden from screen readers', async () => {
      const { click, all, element } = await setup();
      await click('[data-section="card"]');

      const miniatures = all('[data-item] app-design-swatch');
      expect(miniatures).toHaveLength(6);
      expect(miniatures.every((one) => one.getAttribute('aria-hidden') === 'true')).toBe(true);
      expect(snapshotHtml(element.querySelector('section')!)).toMatchSnapshot();
    });

    it('puts a design in the cart and takes it out with the same button', async () => {
      const { click, text, lines, find } = await setup();
      await click('[data-section="card"]');

      await click('[data-item="hologram"] [data-state="add"]');
      expect(text('[data-item="hologram"] [data-state]')).toBe('In the cart');
      expect(find('[data-item="hologram"]')!.classList).toContain('pg-sel');
      expect(lines()).toEqual(['Hologram ₽6,000']);

      await click('[data-item="hologram"] [data-state="inCart"]');
      expect(lines()).toEqual([]);
    });

    it('wears a design bought', async () => {
      const { http, click, text, find, fixture } = await setup({
        cosmetics: ['card-style:passport', 'card-style:hologram'],
      });
      await click('[data-section="card"]');
      await click('[data-item="hologram"] [data-state="use"]');
      const request = http.expectOne(TRAINER_URL);
      expect(request.request.body).toEqual({ cardStyle: 'hologram' });
      request.flush({ ...ASH_SESSION.user, cardStyle: 'hologram' });
      await settle();
      await fixture.whenStable();

      expect(text('[data-item="hologram"] [data-state]')).toBe('In use');
      expect(find<HTMLButtonElement>('[data-item="hologram"] [data-state]')!.disabled).toBe(true);
    });

    it('opens the card on the design tried', async () => {
      const { http, click, find, fixture } = await setup({ cosmetics: ['card-style:pixel'] });
      await click('[data-section="card"]');

      // The card asks for the dates of the captures, once
      find('[data-item="collector"] [data-try]')!.click();
      TestBed.tick();
      http.expectOne(COPIES_URL).flush({ copies: [], boxSize: 30, boxes: 40 });
      await fixture.whenStable();
      expect(find('app-trainer-card [data-style="collector"]')).not.toBeNull();
      expect(find('app-trainer-card [data-shop-action="add"]')).not.toBeNull();

      await click('[data-testid="close-card"]');
      expect(find('app-trainer-card')).toBeNull();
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

    it('sells the ten themes with their colours, and Kanto is everybody’s', async () => {
      const { click, shelf, text, find, element } = await setup({}, 20000, { section: 'themes' });

      expect(shelf()).toEqual([
        'kanto',
        'lavender',
        'forest',
        'cerulean',
        'cinnabar',
        'league',
        'fuchsia',
        'saffron',
        'safari',
        'rocket',
      ]);
      expect(text('[data-item="kanto"] [data-price]')).toBe('In use');
      expect(text('[data-item="kanto"] [data-state]')).toBe('In use');
      // Wearing it already, there is nothing to try
      expect(find('[data-item="kanto"] [data-try]')).toBeNull();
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
      expect(text('[data-item="cinnabar"] [data-state]')).toBe('In the cart');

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
      expect(text('[data-item="league"] [data-state]')).toBe('In use');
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
