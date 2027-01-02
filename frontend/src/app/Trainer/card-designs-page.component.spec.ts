import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CartStore } from '../Shop/cart.store';
import { CAPTURES_URL, COPIES_URL } from '../services/capture.service';
import { POKEMON_LIST_URL } from '../services/pokemon.service';
import { WALLET_URL } from '../services/wallet.service';
import { SHINY_SHOP_URL } from '../services/shiny-shop.service';
import { shinyShopOf } from '../testing/shiny-shop';
import { capturesOf } from '../testing/captures';
import { pokemonListResponse } from '../testing/pokemon';
import { TRAINER_URL } from '../services/trainer.service';
import { snapshotHtml } from '../testing/html';
import { flushInventory } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { CardDesignsPageComponent } from './card-designs-page.component';

describe('CardDesignsPageComponent', () => {
  afterEach(() => {
    TestBed.inject(CartStore).clear();
    localStorage.clear();
  });

  async function setup(upgrades: string[] = [], shinyTokens = 12) {
    storeSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(CardDesignsPageComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf([]));
    http.expectOne(COPIES_URL).flush({ copies: [], boxSize: 30, boxes: 40 });
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse());
    await flushInventory(http, { cosmetics: ['card-style:journal'] });
    http.expectOne(WALLET_URL).flush({ pokedollars: 0, shinyTokens });
    http.expectOne(SHINY_SHOP_URL).flush(shinyShopOf({ owned: upgrades, shinyTokens }));
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const button = (design: string) =>
      element.querySelector<HTMLButtonElement>(`[data-design="${design}"] button`)!;
    const press = async (design: string) => {
      button(design).click();
      await fixture.whenStable();
    };
    const label = (design: string) => button(design).textContent!.trim();
    return { fixture, element, button, press, label, http };
  }

  it('shows every design with its miniature and what can be done with it', async () => {
    const { element, button, label } = await setup();

    expect(element.querySelector('.pg-ph h1')?.textContent).toBe('Choose your design');
    expect(element.querySelector('.pg-ph p')?.textContent).toBe(
      'Designs you do not own are sold in the shop.',
    );
    expect(element.querySelector('.pg-ph a')?.getAttribute('href')).toBe('/card');
    expect(element.querySelectorAll('[data-design]')).toHaveLength(8);
    expect(label('classic')).toBe('In use');
    expect(button('classic').disabled).toBe(true);
    expect(label('journal')).toBe('Use');
    expect(label('collector')).toBe('Add to cart');
    expect(element.querySelector('[data-design="collector"] [data-price]')!.textContent).toBe(
      '₽8,000',
    );
    expect(snapshotHtml(element.querySelector('ul')!)).toMatchSnapshot();
  });

  it('puts a design on sale in the cart, or takes it out', async () => {
    const { press, label, http } = await setup();
    const cart = TestBed.inject(CartStore);

    await press('collector');
    expect(cart.quantity('card-style', 'collector')).toBe(1);
    expect(label('collector')).toBe('In the cart');

    await press('collector');
    expect(cart.quantity('card-style', 'collector')).toBe(0);
    http.expectNone(TRAINER_URL);
  });

  it('wears a design the trainer has', async () => {
    const { press, label, http } = await setup();

    await press('journal');
    const request = http.expectOne(TRAINER_URL);
    expect(request.request.body).toEqual({ cardStyle: 'journal' });
    request.flush({ ...ASH_SESSION.user, cardStyle: 'journal' });

    await vi.waitFor(() => expect(label('journal')).toBe('In use'));
    expect(label('classic')).toBe('Use');
  });

  it('keeps the old design and says so when the new one cannot be saved', async () => {
    const { element, press, label, http } = await setup();

    await press('journal');
    http.expectOne(TRAINER_URL).flush('boom', { status: 500, statusText: 'Error' });

    await vi.waitFor(() =>
      expect(element.querySelector('[role="alert"]')!.textContent).toContain('Could not save'),
    );
    expect(label('classic')).toBe('In use');
  });

  it('shows the iridescent design locked, saying where it is got', async () => {
    const { element } = await setup();
    const card = element.querySelector<HTMLElement>('[data-design="iridescent"]')!;

    expect(card.querySelector('button')).toBeNull();
    expect(card.querySelector('a')!.getAttribute('href')).toBe('/shop/tokens');
    expect(card.querySelector('[data-locked]')!.textContent).toContain(
      'Got in the shiny token shop',
    );
    expect(snapshotHtml(card)).toMatchSnapshot();
  });

  it('has no way into the token shop until its door is there', async () => {
    const { element } = await setup([], 0);
    const card = element.querySelector('[data-design="iridescent"]')!;

    expect(card.querySelector('a')).toBeNull();
    expect(card.querySelector('[data-locked]')).not.toBeNull();
  });

  it('wears the iridescent design with its upgrade', async () => {
    const { element, press, label, http } = await setup(['iridescent-style']);
    expect(label('iridescent')).toBe('Use');
    expect(
      snapshotHtml(element.querySelector<HTMLElement>('[data-design="iridescent"]')!),
    ).toMatchSnapshot();

    await press('iridescent');
    expect(http.expectOne(TRAINER_URL).request.body).toEqual({ cardStyle: 'iridescent' });
  });
});
