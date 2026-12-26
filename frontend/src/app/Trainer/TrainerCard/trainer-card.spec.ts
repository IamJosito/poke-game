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
    /** The design the shop opens it with */
    design = null as string | null,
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
    fixture.componentRef.setInput('design', design);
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
    return { fixture, element, frame, layout, find, press, choose, http, closed };
  }

  const action = (find: (selector: string) => HTMLElement | null) => find('[data-shop-action]');

  it('shows the classic card under one row of controls', async () => {
    const { element, frame, layout } = await setup();

    expect(layout()).toBe('classic');
    const stage = element.querySelector('.stage')!;
    expect([...stage.children].map((child) => child.className)).toEqual([
      'controls',
      'frame card-face',
    ]);
    // The one worn needs no button
    expect(element.querySelector('[data-shop-action]')).toBeNull();
    expect(snapshotHtml(frame())).toMatchSnapshot();
  });

  it('only previews whatever is chosen from the list, also the designs the trainer has', async () => {
    const { layout, choose, find, http } = await setup({
      design: 'pixel',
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

  it('opens on the design tried and puts it in the cart, or takes it out', async () => {
    const { layout, find, press, http, element } = await setup({ design: 'collector' });
    const cart = TestBed.inject(CartStore);

    expect(layout()).toBe('collector');
    expect(action(find)!.getAttribute('data-shop-action')).toBe('add');
    expect(action(find)!.textContent!.trim()).toBe('Add to cart · ₽8,000');
    expect(snapshotHtml(element.querySelector('.controls')!)).toMatchSnapshot();

    await press('[data-shop-action]');
    expect(cart.quantity('card-style', 'collector')).toBe(1);
    expect(action(find)!.getAttribute('data-shop-action')).toBe('inCart');
    expect(action(find)!.getAttribute('aria-pressed')).toBe('true');

    await press('[data-shop-action]');
    expect(cart.quantity('card-style', 'collector')).toBe(0);
    http.expectNone(TRAINER_URL);
    cart.clear();
  });

  it('shows the price an admin set, on the list and on the button', async () => {
    const { choose, find, press, http, fixture } = await setup();

    void TestBed.inject(PriceStore).load();
    http.expectOne(PRICES_URL).flush({
      prices: [{ kind: 'card-style', id: 'collector', price: 1234 }],
    });
    await settle();
    await fixture.whenStable();
    await choose('collector');

    expect(action(find)!.textContent!.trim()).toBe('Add to cart · ₽1,234');
    await press('[data-testid="design-select"]');
    expect(find('[data-design="collector"] [data-status]')!.textContent!.trim()).toBe('₽1,234');
  });

  it('wears a design the trainer has with the button', async () => {
    const { find, press, http, fixture, element } = await setup({
      design: 'journal',
      cosmetics: ['card-style:journal'],
    });

    await press('[data-shop-action]');
    const request = http.expectOne(TRAINER_URL);
    expect(request.request.body).toEqual({ cardStyle: 'journal' });
    request.flush({ ...ASH, cardStyle: 'journal' });
    await settle();
    await fixture.whenStable();

    expect(action(find)).toBeNull();
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });

  it('says when the design cannot be saved, and keeps the old one worn', async () => {
    const { find, press, http, element } = await setup({
      design: 'journal',
      cosmetics: ['card-style:journal'],
    });

    await press('[data-shop-action]');
    http.expectOne(TRAINER_URL).flush('boom', { status: 500, statusText: 'Error' });

    await vi.waitFor(() =>
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not save'),
    );
    expect(action(find)!.getAttribute('data-shop-action')).toBe('use');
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
});
