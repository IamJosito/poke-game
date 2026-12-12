import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Inventory } from '../models/inventory.model';
import { INVENTORY_URL } from '../services/inventory.service';
import { ITEM_URL } from '../services/item-description.service';
import { LanguageService } from '../services/language.service';
import { TRAINER_URL } from '../services/trainer.service';
import { WALLET_URL } from '../services/wallet.service';
import { ToastService } from '../shared/Toast/toast.service';
import { snapshotHtml } from '../testing/html';
import { flushInventory, inventoryOf, settle } from '../testing/inventory';
import { itemResponse } from '../testing/item';
import { ASH_SESSION, storeSession } from '../testing/session';
import { BagComponent } from './bag.component';

const CONFIRM = 'app-confirm-dialog .card-button:not(.card-button--ghost)';

describe('BagComponent', () => {
  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    vi.restoreAllMocks();
  });

  async function setup(inventory: Partial<Inventory> = {}, loaded = true) {
    storeSession(ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(BagComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    if (loaded) {
      await flushInventory(http, inventory);
    }
    await fixture.whenStable();
    http.match(WALLET_URL).forEach((request) => request.flush({ pokedollars: 0, shinyTokens: 0 }));
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const click = async (selector: string) => {
      find(selector)!.click();
      await fixture.whenStable();
    };
    const pick = (id: string) => click(`[data-item="${id}"] button`);
    const rows = () =>
      [...element.querySelectorAll('[data-item]')].map((row) => row.getAttribute('data-item'));
    const answer = async () => {
      await settle();
      await fixture.whenStable();
    };
    const toasts = () =>
      TestBed.inject(ToastService)
        .toasts()
        .map(({ ok, message }) => [ok, message]);
    const main = () => find('main')!;
    return { fixture, http, element, find, text, click, pick, rows, answer, toasts, main };
  }

  it('starts on the materials, which the game does not have yet', async () => {
    const { find, text, rows, main } = await setup();

    expect(find('[data-section="materials"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(rows()).toEqual([]);
    expect(text('[data-empty] h3')).toBe('You have no materials');
    expect(find('[data-empty] a')!.getAttribute('href')).toBe('/shop');
    expect(text('[data-choose]')).toBe(
      'When you have something here, its description will show in this panel.',
    );
    expect(text('[data-choose-small]')).toBe('Select an item to see its description.');
    expect(snapshotHtml(main())).toMatchSnapshot();
  });

  it('lists the balls and describes the chosen one with the text of PokeAPI', async () => {
    const { http, click, pick, rows, text, find, fixture, main } = await setup({
      pokeballs: [
        { id: 'great-ball', quantity: 3 },
        { id: 'poke-ball', quantity: 12 },
      ],
    });

    await click('[data-section="balls"]');
    expect(rows()).toEqual(['poke-ball', 'great-ball']);

    await pick('poke-ball');
    expect(text('[data-description]')).toBe('Loading the description...');
    http
      .expectOne(`${ITEM_URL}/poke-ball`)
      .flush(itemResponse(['en', 25, 'A ball.'], ['es', 25, 'Una bola.']));
    await fixture.whenStable();

    expect(text('[data-description]')).toBe('A ball.');
    expect(text('[data-owned]')).toBe('In the bag: ×12');
    expect(text('[data-note]')).toBe(
      'Poké Balls are not used from the bag: they are spent when catching.',
    );
    expect(find('[data-use]')).toBeNull();
    expect(find('[data-drop]')).not.toBeNull();
    expect(snapshotHtml(main())).toMatchSnapshot();

    TestBed.inject(LanguageService).use('es');
    await TestBed.inject(LanguageService).ready();
    await fixture.whenStable();
    expect(text('[data-description]')).toBe('Una bola.');

    await pick('great-ball');
    http
      .expectOne(`${ITEM_URL}/great-ball`)
      .flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(text('[data-description]')).toBe('Sin descripción disponible.');
  });

  it('says it is loading until the server answers', async () => {
    const { click, find, rows } = await setup({}, false);

    await click('[data-section="balls"]');

    expect(find('[data-loading]')).not.toBeNull();
    expect(find('[data-empty]')).toBeNull();
    expect(rows()).toEqual([]);
  });

  it('uses a berry, with what it does and the one working', async () => {
    const { http, click, pick, text, find, answer, toasts, main } = await setup({
      berries: [{ id: 'cheri-berry', quantity: 2 }],
    });
    await click('[data-section="berries"]');
    await pick('cheri-berry');
    http.expectOne(`${ITEM_URL}/cheri-berry`).flush(itemResponse(['en', 20, 'Cures paralysis.']));

    await click('[data-use]');
    expect(find<HTMLButtonElement>('[data-use]')!.disabled).toBe(true);
    const request = http.expectOne(`${INVENTORY_URL}/berries`);
    expect(request.request.body).toEqual({ berry: 'cheri-berry' });
    request.flush(
      inventoryOf({
        berries: [{ id: 'cheri-berry', quantity: 1 }],
        activeBerry: { id: 'cheri-berry', endsAt: '2026-12-12T10:03:00Z', secondsLeft: 180 },
      }),
    );
    await answer();

    expect(toasts()).toEqual([[true, 'You used Cheri Berry.']]);
    expect(text('[data-owned]')).toBe('In the bag: ×1');
    expect(find('[data-active-berry]')).not.toBeNull();
    expect([...main().querySelectorAll('[data-note]')].map((note) => note.textContent)).toEqual([
      'Wild Pokémon run away less often.',
      'Using another berry replaces the one working.',
    ]);
    expect(snapshotHtml(main())).toMatchSnapshot();
  });

  it.each([
    [409, 'You have none of that berry left.'],
    [500, 'Could not use the berry. Try again.'],
  ])('says why a berry could not be used (%i)', async (status, message) => {
    const { http, click, pick, answer, toasts } = await setup({
      berries: [{ id: 'cheri-berry', quantity: 1 }],
    });
    await click('[data-section="berries"]');
    await pick('cheri-berry');

    await click('[data-use]');
    http.expectOne(`${INVENTORY_URL}/berries`).flush(null, { status, statusText: 'Error' });
    await flushInventory(http);
    await answer();

    expect(toasts()).toEqual([[false, message]]);
  });

  it('wears a card design or a theme, among the free and the bought ones', async () => {
    const { http, click, pick, rows, text, find, answer, toasts, main } = await setup({
      cosmetics: ['card-style:pixel', 'theme:lavender', 'trainer-sprite:brock'],
    });
    await click('[data-section="keys"]');

    expect(rows()).toEqual(['classic', 'pixel', 'kanto', 'lavender']);
    await pick('classic');
    expect(find<HTMLButtonElement>('[data-use]')!.disabled).toBe(true);
    expect(text('[data-use]')).toBe('In use');
    expect(find('[data-drop]')).toBeNull();
    expect(find('[data-owned]')).toBeNull();
    expect(snapshotHtml(main())).toMatchSnapshot();

    await pick('pixel');
    expect(text('[data-description]')).toBe('Trainer card design. Using it makes it your card.');
    await click('[data-use]');
    const card = http.expectOne(TRAINER_URL);
    expect(card.request.body).toEqual({ cardStyle: 'pixel' });
    card.flush({ ...ASH_SESSION.user, cardStyle: 'pixel' });
    await answer();
    expect(text('[data-use]')).toBe('In use');

    await pick('lavender');
    await click('[data-use]');
    const theme = http.expectOne(TRAINER_URL);
    expect(theme.request.body).toEqual({ theme: 'lavender' });
    theme.flush({ ...ASH_SESSION.user, cardStyle: 'pixel', theme: 'lavender' });
    await answer();

    expect(toasts()).toEqual([
      [true, 'Card changed: Retro pixel.'],
      [true, 'Theme applied: Lavender Town.'],
    ]);
  });

  it('says when a theme could not be worn', async () => {
    const { http, click, pick, answer, toasts } = await setup({ cosmetics: ['theme:forest'] });
    await click('[data-section="keys"]');
    await pick('forest');

    await click('[data-use]');
    http.expectOne(TRAINER_URL).flush(null, { status: 403, statusText: 'Forbidden' });
    await answer();

    expect(toasts()).toEqual([[false, expect.any(String)]]);
  });

  it('throws away the units chosen, or all of them', async () => {
    const { http, click, pick, rows, text, find, answer, toasts } = await setup({
      pokeballs: [{ id: 'poke-ball', quantity: 5 }],
    });
    await click('[data-section="balls"]');
    await pick('poke-ball');

    await click('[data-drop]');
    expect(text('[data-drop-left]')).toBe('You have ×5 and will keep ×4.');
    // A click without the pointer, as from the keyboard, counts one unit
    await click('app-confirm-dialog [data-more]');
    expect(text('[data-drop-left]')).toBe('You have ×5 and will keep ×3.');
    expect(snapshotHtml(find('app-confirm-dialog')!)).toMatchSnapshot();

    await click(CONFIRM);
    expect(find('app-confirm-dialog')).toBeNull();
    const some = http.expectOne(`${INVENTORY_URL}/discard`);
    expect(some.request.body).toEqual({ itemId: 'poke-ball', quantity: 2 });
    some.flush(inventoryOf({ pokeballs: [{ id: 'poke-ball', quantity: 3 }] }));
    await answer();
    expect(text('[data-owned]')).toBe('In the bag: ×3');

    await click('[data-drop]');
    await click('[data-drop-all]');
    expect(text('[data-drop-left]')).toBe('You have ×3 and will keep ×0.');
    await click(CONFIRM);
    http.expectOne(`${INVENTORY_URL}/discard`).flush(inventoryOf({ pokeballs: [] }));
    await answer();

    expect(rows()).toEqual([]);
    expect(find('[data-empty]')).not.toBeNull();
    expect(find('[data-choose]')).not.toBeNull();
    expect(toasts()).toEqual([
      [true, 'You threw away 2 × Poké Ball.'],
      [true, 'You threw away 3 × Poké Ball.'],
    ]);
  });

  it('throws nothing away when cancelled', async () => {
    const { http, click, pick, find } = await setup({
      pokeballs: [{ id: 'poke-ball', quantity: 5 }],
    });
    await click('[data-section="balls"]');
    await pick('poke-ball');

    await click('[data-drop]');
    await click('app-confirm-dialog .card-button--ghost');

    expect(find('app-confirm-dialog')).toBeNull();
    http.expectNone(`${INVENTORY_URL}/discard`);
  });

  it.each([
    [409, 'You do not have that many.'],
    [500, 'Could not throw it away. Try again.'],
  ])('says why it could not throw away (%i)', async (status, message) => {
    const { http, click, pick, answer, toasts } = await setup({
      pokeballs: [{ id: 'poke-ball', quantity: 5 }],
    });
    await click('[data-section="balls"]');
    await pick('poke-ball');
    await click('[data-drop]');

    await click(CONFIRM);
    http.expectOne(`${INVENTORY_URL}/discard`).flush(null, { status, statusText: 'Error' });
    await flushInventory(http);
    await answer();

    expect(toasts()).toEqual([[false, message]]);
  });
});
