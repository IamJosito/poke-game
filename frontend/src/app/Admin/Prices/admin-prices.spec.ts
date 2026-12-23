import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { loadHeldItems } from '../../catalog/held-items';
import { provideRouter } from '@angular/router';
import { ItemPrice } from '../../models/price.model';
import { AUTH_URL } from '../../services/auth.service';
import { CAPTURES_URL } from '../../services/capture.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { ADMIN_PRICES_URL } from '../../services/price.service';
import { ToastService } from '../../shared/Toast/toast.service';
import { capturesOf } from '../../testing/captures';
import { snapshotHtml } from '../../testing/html';
import { settle } from '../../testing/inventory';
import { pokemonListResponse } from '../../testing/pokemon';
import { OAK_ADMIN_SESSION, storeSession } from '../../testing/session';
import { AdminPricesComponent, duplicatePay } from './admin-prices';

const ITEMS: ItemPrice[] = [
  { kind: 'ball', id: 'poke-ball', buy: 200, sell: 100 },
  { kind: 'berry', id: 'oran-berry', buy: null, sell: 50 },
  { kind: 'material', id: 'iron', buy: null, sell: 30 },
  { kind: 'recipe', id: 'recipe-great-ball', buy: null, sell: null },
  { kind: 'card-style', id: 'journal', buy: 2000, sell: null },
  { kind: 'trainer-sprite', id: 'brock', buy: 500, sell: null },
  { kind: 'theme', id: 'johto', buy: 1000, sell: null },
  { kind: 'pickaxe', id: 'iron', buy: 2000, sell: null },
  { kind: 'soundStyle', id: 'calma', buy: 5000, sell: null },
];

describe('AdminPricesComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(items: ItemPrice[] | null = ITEMS) {
    // The names of the items to hold
    await loadHeldItems();
    storeSession(OAK_ADMIN_SESSION);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminPricesComponent);
    const element = fixture.nativeElement as HTMLElement;
    const render = async () => {
      TestBed.tick();
      http.match(`${AUTH_URL}/me`);
      http.match(CAPTURES_URL).forEach((request) => request.flush(capturesOf([1])));
      http
        .match(FIRST_GENERATION_URL)
        .forEach((request) => request.flush(pokemonListResponse('bulbasaur')));
      await settle();
      await settle();
      TestBed.tick();
    };
    await render();
    const list = http.expectOne(ADMIN_PRICES_URL);
    if (items) {
      list.flush({ items });
    } else {
      list.flush(null, { status: 500, statusText: 'Error' });
    }
    await render();

    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const shown = () =>
      [...element.querySelectorAll('[data-item]')].map((item) => item.getAttribute('data-item'));
    const field = (item: string, type: string) =>
      find<HTMLInputElement>(`[data-item="${item}"] [data-price-input="${type}"]`)!;
    const save = (item: string, type: string) =>
      find<HTMLButtonElement>(`[data-item="${item}"] [data-save="${type}"]`)!;
    const write = async (input: HTMLInputElement, value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await render();
    };
    const error = (item: string) => find(`[data-item="${item}"] [data-error]`)?.textContent?.trim();
    return { element, http, render, find, shown, field, save, write, error };
  }

  it('lists what has a price, with the fields of what is bought and sold', async () => {
    const { element, field, find, save } = await setup();

    expect(snapshotHtml(element)).toMatchSnapshot();
    expect(field('ball:poke-ball', 'buy').value).toBe('200');
    expect(save('ball:poke-ball', 'buy').disabled).toBe(true);
    expect(find('[data-item="berry:oran-berry"] [data-price-input="buy"]')).toBeNull();
    expect(find('[data-item="berry:oran-berry"] [data-not-sold="buy"]')).not.toBeNull();
  });

  it('searches by name and filters by kind', async () => {
    const { element, find, shown, write, render } = await setup();

    await write(find<HTMLInputElement>('[data-search]')!, ' poke ');
    expect(shown()).toEqual(['ball:poke-ball']);
    await write(find<HTMLInputElement>('[data-search]')!, 'zzz');
    expect(element.querySelector('[data-none]')).not.toBeNull();
    await write(find<HTMLInputElement>('[data-search]')!, '');

    find('[data-filter="pickaxe"]')!.click();
    await render();
    expect(shown()).toEqual(['pickaxe:iron']);

    find('[data-filter="soundStyle"]')!.click();
    await render();
    expect(shown()).toEqual(['soundStyle:calma']);
  });

  it('works out what is repeated as the server does', () => {
    // The same prices as `ItemGainTest` in the backend, which is what is paid
    expect([4000, 4321, 1, 999_999, null].map(duplicatePay)).toEqual([
      2000, 2160, 0, 499_999, 10_000,
    ]);
  });

  it('says what an item to hold pays when it is repeated, by its price now', async () => {
    const { find, shown, render } = await setup([
      { kind: 'held-item', id: 'charcoal', buy: 4321, sell: null },
      { kind: 'held-item', id: 'leftovers', buy: null, sell: null },
      { kind: 'berry', id: 'sitrus-berry', buy: 1500, sell: null },
    ]);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();

    expect(text('[data-item="held-item:charcoal"] [data-duplicate]')).toBe(
      'If it comes repeated₽2,160',
    );
    expect(text('[data-item="held-item:leftovers"] [data-duplicate]')).toBe(
      'If it comes repeated₽10,000',
    );
    expect(text('[data-item="held-item:leftovers"] [data-not-sold="buy"]')).toBe(
      'Cannot be bought',
    );
    expect(text('[data-item="held-item:leftovers"] [data-held-item-kind]')).toBe('Rare');
    // The berries pile up, so none is repeated
    expect(find('[data-item="berry:sitrus-berry"] [data-duplicate]')).toBeNull();

    find('[data-filter="held-item"]')!.click();
    await render();
    expect(shown()).toEqual(['held-item:charcoal', 'held-item:leftovers']);
  });

  it('saves one price at a time', async () => {
    const { http, render, field, save, write } = await setup();

    await write(field('ball:poke-ball', 'buy'), '250');
    save('ball:poke-ball', 'buy').click();
    await render();
    expect(save('ball:poke-ball', 'buy').disabled).toBe(true);
    const request = http.expectOne(`${ADMIN_PRICES_URL}/ball/poke-ball`);
    expect(request.request.body).toEqual({ priceType: 'buy', price: 250 });
    request.flush({ kind: 'ball', id: 'poke-ball', buy: 250, sell: 100 });
    await render();

    expect(field('ball:poke-ball', 'buy').value).toBe('250');
    expect(save('ball:poke-ball', 'buy').disabled).toBe(true);
    expect(TestBed.inject(ToastService).toasts()[0].message).toBe('Price of Poké Ball saved.');
  });

  it('refuses a price out of range without asking, and takes a sale for nothing', async () => {
    const { http, render, field, save, write, error } = await setup();

    for (const value of ['0', '1000000', '2.5', '']) {
      await write(field('ball:poke-ball', 'buy'), value);
      save('ball:poke-ball', 'buy').click();
      await render();
      expect(error('ball:poke-ball')).toBe('Write a whole number from 1 to 999999.');
    }
    await write(field('ball:poke-ball', 'sell'), '0');
    save('ball:poke-ball', 'sell').click();
    await render();
    http.expectOne(`${ADMIN_PRICES_URL}/ball/poke-ball`);
  });

  it.each([
    [400, 'INVALID_PRICE', 'Write a whole number from 1 to 999999.'],
    [400, 'NOT_SOLD', 'This item does not have that price.'],
    [404, 'ITEM_NOT_FOUND', 'This item no longer exists.'],
    [500, undefined, 'The price could not be saved.'],
  ])('says why a price was not saved (%i %s)', async (status, code, message) => {
    const { http, render, field, save, write, error } = await setup();

    await write(field('ball:poke-ball', 'buy'), '5');
    save('ball:poke-ball', 'buy').click();
    await render();
    http
      .expectOne(`${ADMIN_PRICES_URL}/ball/poke-ball`)
      .flush({ code }, { status, statusText: 'No' });
    await render();

    expect(error('ball:poke-ball')).toBe(message);
    expect(field('ball:poke-ball', 'buy').value).toBe('5');
  });

  it('lets the prices be asked for again when they fail to load', async () => {
    const { http, render, find, shown } = await setup(null);
    expect(find('[data-load-error]')).not.toBeNull();

    find<HTMLButtonElement>('[data-load-error] + button')!.click();
    await render();
    http.expectOne(ADMIN_PRICES_URL).flush({ items: ITEMS });
    await render();

    expect(shown()).toHaveLength(ITEMS.length);
  });
});
