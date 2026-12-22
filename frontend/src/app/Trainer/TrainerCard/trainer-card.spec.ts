import { PRICES_URL } from '../../services/price.service';
import { PriceStore } from '../../store/price.store';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { User } from '../../models/auth.model';
import { PokemonCopy } from '../../models/capture.model';
import { CAPTURES_URL, COPIES_URL } from '../../services/capture.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { TRAINER_URL } from '../../services/trainer.service';
import { WALLET_URL } from '../../services/wallet.service';
import { capturesOf, copyOf } from '../../testing/captures';
import { snapshotHtml } from '../../testing/html';
import { flushInventory, settle } from '../../testing/inventory';
import { pokemonListResponse } from '../../testing/pokemon';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { CartStore } from '../../Shop/cart.store';
import { TrainerCardComponent } from './trainer-card';

const ASH: User = {
  ...ASH_SESSION.user,
  createdAt: '2023-01-05T12:00:00Z',
  trainerSprite: null,
  cardStyle: null,
};

/** One copy of each Pokémon, caught on the day of its place in the list */
function copiesOf(caught: { pokemonId: number; day: number }[]): PokemonCopy[] {
  return caught.map(({ pokemonId, day }, index) =>
    copyOf({
      id: index + 1,
      pokemonId,
      capturedAt: `2026-12-0${day}T10:00:00Z`,
      box: 1,
      slot: index,
    }),
  );
}

describe('TrainerCardComponent', () => {
  afterEach(() => {
    localStorage.clear();
    document.body.replaceChildren();
  });

  async function setup({
    user = ASH,
    captured = [1, 2, 3],
    copies = copiesOf([
      { pokemonId: 2, day: 1 },
      { pokemonId: 3, day: 2 },
      { pokemonId: 1, day: 3 },
    ]),
    cosmetics = [] as string[],
    pokedollars = 12450,
    names = ['bulbasaur', 'ivysaur', 'venusaur'],
    /** The design the shop opens it with, in its own mode */
    shopDesign = null as string | null,
    page = false,
  } = {}) {
    storeSession({ ...ASH_SESSION, user });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'minigames', children: [] },
          { path: 'shop', children: [] },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const fixture = TestBed.createComponent(TrainerCardComponent);
    if (shopDesign) {
      fixture.componentRef.setInput('shopMode', true);
      fixture.componentRef.setInput('design', shopDesign);
    }
    if (page) {
      fixture.componentRef.setInput('page', true);
    }
    // Focus only moves to elements of the document
    document.body.appendChild(fixture.nativeElement);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf(captured));
    http.expectOne(COPIES_URL).flush({ copies, boxSize: 30, boxes: 40 });
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse(...names));
    await flushInventory(http, { cosmetics });
    await settle();
    http.expectOne(WALLET_URL).flush({ pokedollars, shinyTokens: 0 });
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const frame = () => element.querySelector<HTMLElement>('.frame')!;
    const layout = () => frame().querySelector('[data-layout]')!.getAttribute('data-layout');
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const press = async (selector: string) => {
      find(selector)!.click();
      await fixture.whenStable();
    };
    const choose = async (design: string) => {
      await press('[data-testid="design-select"]');
      await press(`[data-design="${design}"]`);
    };
    const team = () =>
      [...frame().querySelectorAll('[data-testid="team"] li')].map((li) => li.textContent!.trim());
    const rows = () =>
      [...frame().querySelectorAll('.card-row')].map(
        (row) =>
          `${row.querySelector('dt')!.textContent!.trim()}: ${row.querySelector('dd')!.textContent!.trim()}`,
      );
    return { fixture, element, frame, layout, find, press, choose, team, rows, http, closed };
  }

  it('shows the classic card under one row of controls, with nothing below it', async () => {
    const { element, frame, layout, rows, team } = await setup();

    expect(layout()).toBe('classic');
    expect(rows()).toEqual([
      'ID No.: 000001',
      'Name: ash',
      'Money: ₽12,450',
      'Pokédex: 3 Pokémon',
      'Play time: —',
      'Adventure started: 01/05/2023',
      'Hall of Fame debut: —',
    ]);
    // The team: the latest captures first
    expect(team()).toEqual(['Bulbasaur', 'Venusaur', 'Ivysaur']);
    // No circles of colours nor «Change character» text any more
    expect(element.querySelector('[data-card-style]')).toBeNull();
    expect(element.textContent).not.toContain('Card style');
    const stage = element.querySelector('.stage')!;
    expect([...stage.children].map((child) => child.className)).toEqual(['controls', 'frame']);
    expect(element.querySelector('[data-testid="buy-design"]')).toBeNull();
    expect(snapshotHtml(frame())).toMatchSnapshot();
  });

  it('keeps six species in the team, without repeating any', async () => {
    const { team } = await setup({
      captured: [1, 2, 3, 4, 5, 6, 7, 8],
      // Bulbasaur, the first one caught, is caught again on the last day
      copies: copiesOf(
        [1, 2, 3, 4, 5, 6, 7, 8, 1].map((pokemonId, day) => ({ pokemonId, day: day + 1 })),
      ),
      names: [
        'bulbasaur',
        'ivysaur',
        'venusaur',
        'charmander',
        'charmeleon',
        'charizard',
        'squirtle',
        'wartortle',
      ],
    });

    expect(team()).toEqual([
      'Bulbasaur',
      'Wartortle',
      'Squirtle',
      'Charizard',
      'Charmeleon',
      'Charmander',
    ]);
  });

  it('shows the last ones of the Pokédex until the dates of the copies arrive', async () => {
    const { team } = await setup({ copies: [] });

    expect(team()).toEqual(['Venusaur', 'Ivysaur', 'Bulbasaur']);
  });

  it('shows the design the trainer wears; a retired colour shows the classic one', async () => {
    const worn = await setup({ user: { ...ASH, cardStyle: 'hologram' } });
    expect(worn.layout()).toBe('hologram');
    expect(worn.frame().dataset['style']).toBe('hologram');

    TestBed.resetTestingModule();
    document.body.replaceChildren();
    const retired = await setup({ user: { ...ASH, cardStyle: 'gold' } });
    expect(retired.layout()).toBe('classic');
  });

  it('wears a design the trainer has at once, and keeps it once saved', async () => {
    const { layout, choose, http, find } = await setup({ cosmetics: ['card-style:pixel'] });

    await choose('pixel');

    expect(layout()).toBe('pixel');
    const request = http.expectOne(TRAINER_URL);
    expect(request.request.body).toEqual({ cardStyle: 'pixel' });
    request.flush({ ...ASH, cardStyle: 'pixel' });
    await vi.waitFor(() => expect(layout()).toBe('pixel'));
    expect(find('[data-testid="buy-design"]')).toBeNull();

    // Back to the free classic one, which nobody buys
    await choose('classic');
    http.expectOne(TRAINER_URL).flush({ ...ASH, cardStyle: 'classic' });
    await vi.waitFor(() => expect(layout()).toBe('classic'));
  });

  it('goes back to the old design when the new one cannot be saved', async () => {
    const { layout, choose, http, element } = await setup({ cosmetics: ['card-style:journal'] });

    await choose('journal');
    http.expectOne(TRAINER_URL).flush('boom', { status: 500, statusText: 'Error' });

    await vi.waitFor(() =>
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not save'),
    );
    expect(layout()).toBe('classic');
  });

  it('shows the price an admin set, on the list and on the way to the shop', async () => {
    const { choose, find, press, http, fixture } = await setup();

    void TestBed.inject(PriceStore).load();
    http.expectOne(PRICES_URL).flush({
      prices: [{ kind: 'card-style', id: 'collector', price: 1234 }],
    });
    await settle();
    await fixture.whenStable();
    await choose('collector');

    expect(find('[data-testid="buy-design"] .buy-short')!.textContent!.trim()).toBe('₽1,234');
    await press('[data-testid="design-select"]');
    expect(find('[data-design="collector"] .design-select-status')!.textContent!.trim()).toBe(
      '🔒 ₽1,234',
    );
  });

  it('previews a design not bought without saving it, with the way to the shop', async () => {
    const { layout, choose, http, find, press, closed, element } = await setup();

    await choose('collector');

    expect(layout()).toBe('collector');
    http.expectNone(TRAINER_URL);
    const buy = find<HTMLAnchorElement>('[data-testid="buy-design"]')!;
    expect(buy.getAttribute('href')).toBe('/shop?section=card');
    expect(buy.getAttribute('aria-label')).toBe('Buy in the shop · ₽8,000');
    expect(buy.querySelector('.buy-long')!.textContent!.trim()).toBe('Buy in the shop · ₽8,000');
    expect(buy.querySelector('.buy-short')!.textContent!.trim()).toBe('₽8,000');
    expect(buy.querySelector('svg')).not.toBeNull();
    // The list still says which one is worn
    await press('[data-testid="design-select"]');
    expect(
      [...element.querySelectorAll('[role="option"]')].map((option) =>
        [...option.children].map((part) => part.textContent!.trim()).join(' '),
      )[0],
    ).toBe('Classic In use ✓');
    await press('[data-design="collector"]');
    expect(snapshotHtml(element.querySelector('.controls')!)).toMatchSnapshot();

    buy.click();
    expect(closed).toHaveBeenCalled();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/shop?section=card'));
  });

  it('stops the preview when a design the trainer has is chosen', async () => {
    const { layout, choose, find, http } = await setup();

    await choose('passport');
    expect(find('[data-testid="buy-design"]')).not.toBeNull();
    await choose('classic');

    expect(layout()).toBe('classic');
    expect(find('[data-testid="buy-design"]')).toBeNull();
    // It was already worn: nothing to save
    http.expectNone(TRAINER_URL);
  });

  it('opens the characters over the card, and gives the focus back to the character', async () => {
    const { element, press, find, closed } = await setup({
      user: { ...ASH, cardStyle: 'journal' },
      cosmetics: ['card-style:journal'],
    });
    const picker = () => element.querySelector('app-character-picker dialog');

    await press('[data-testid="change-character"]');
    expect(element.querySelectorAll('dialog')).toHaveLength(2);

    await press('[data-testid="back-to-card"]');
    expect(picker()).toBeNull();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(find('[data-testid="change-character"]')),
    );
    expect(closed).not.toHaveBeenCalled();
  });

  it('shows the character chosen in the picker', async () => {
    const { frame, press, http } = await setup();

    await press('[data-testid="change-character"]');
    await press('[data-sprite="lyra"]');
    http.expectOne(TRAINER_URL).flush({ ...ASH, trainerSprite: 'lyra' });

    await vi.waitFor(() =>
      expect(frame().querySelector('img[alt="Lyra"]')?.getAttribute('src')).toBe(
        '/assets/trainers/lyra.png',
      ),
    );
  });

  it('closes with the X, Escape or a click outside the card', async () => {
    const { element, frame, press, closed } = await setup();
    const dialog = element.querySelector('dialog')!;

    frame().click();
    expect(closed).not.toHaveBeenCalled();

    await press('[data-testid="close-card"]');
    dialog.click();
    (element.querySelector('.stage') as HTMLElement).click();
    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);

    expect(closed).toHaveBeenCalledTimes(4);
    expect(escape.defaultPrevented).toBe(true);
  });

  it('shows a visitor without Pokémon an empty team and no start date', async () => {
    const { rows, team, frame } = await setup({
      user: ASH_SESSION.user as User,
      captured: [],
      copies: [],
      pokedollars: 0,
    });

    expect(rows()).toContain('Adventure started: —');
    expect(rows()).toContain('Money: ₽0');
    expect(team()[0]).toContain('You have not caught any Pokémon yet.');
    expect(frame().querySelector('[data-testid="team-empty"] a')).not.toBeNull();
  });

  describe('in the shop', () => {
    const action = (find: (selector: string) => HTMLElement | null) => find('[data-shop-action]');

    it('opens on the design tried and puts it in the cart, or takes it out', async () => {
      const { layout, find, press, http, element } = await setup({ shopDesign: 'collector' });
      const cart = TestBed.inject(CartStore);

      expect(layout()).toBe('collector');
      expect(find('[data-testid="buy-design"]')).toBeNull();
      expect(action(find)!.getAttribute('data-shop-action')).toBe('add');
      expect(action(find)!.getAttribute('aria-label')).toBe('Add to cart · ₽8,000');
      expect(action(find)!.querySelector('.buy-short')!.textContent!.trim()).toBe('₽8,000');
      expect(snapshotHtml(element.querySelector('.controls')!)).toMatchSnapshot();

      await press('[data-shop-action]');
      expect(cart.quantity('card-style', 'collector')).toBe(1);
      expect(action(find)!.getAttribute('data-shop-action')).toBe('inCart');
      expect(action(find)!.getAttribute('aria-label')).toBe('In the cart ✓');
      expect(action(find)!.getAttribute('aria-pressed')).toBe('true');

      await press('[data-shop-action]');
      expect(cart.quantity('card-style', 'collector')).toBe(0);
      http.expectNone(TRAINER_URL);
      cart.clear();
    });

    it('only previews whatever is chosen from the list, also the designs the trainer has', async () => {
      const { layout, choose, find, http } = await setup({
        shopDesign: 'pixel',
        cosmetics: ['card-style:journal'],
      });

      await choose('journal');
      expect(layout()).toBe('journal');
      http.expectNone(TRAINER_URL);
      expect(action(find)!.getAttribute('data-shop-action')).toBe('use');
      expect(action(find)!.textContent!.trim()).toBe('Use this design');

      // The one worn needs no button
      await choose('classic');
      expect(action(find)).toBeNull();
    });

    it('wears a design the trainer has with the button', async () => {
      const { find, press, http, fixture } = await setup({
        shopDesign: 'journal',
        cosmetics: ['card-style:journal'],
      });

      await press('[data-shop-action]');
      const request = http.expectOne(TRAINER_URL);
      expect(request.request.body).toEqual({ cardStyle: 'journal' });
      request.flush({ ...ASH, cardStyle: 'journal' });
      await settle();
      await fixture.whenStable();

      expect(action(find)).toBeNull();
    });
  });

  it('as a page has no cross and does not close with a click outside or a link of the card', async () => {
    const { element, find, closed } = await setup({ page: true });

    expect(find('dialog')!.classList).toContain('page-dialog');
    expect(find('[data-testid="close-card"]')).toBeNull();
    find('dialog')!.click();
    find('[data-backdrop]')!.click();
    expect(closed).not.toHaveBeenCalled();
    expect(element.querySelector('app-classic-card')).not.toBeNull();
  });
});
