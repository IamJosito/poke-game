import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Inventory } from '../models/inventory.model';
import { Workshop } from '../models/workshop.model';
import { WORKSHOP_URL } from '../services/workshop.service';
import { flushWorkshop, workshopOf } from '../testing/workshop';
import { INVENTORY_URL } from '../services/inventory.service';
import { ITEM_URL } from '../services/item-description.service';
import { LanguageService } from '../services/language.service';
import { TRAINER_URL } from '../services/trainer.service';
import { WALLET_URL } from '../services/wallet.service';
import { ToastService } from '../shared/Toast/toast.service';
import { snapshotHtml } from '../testing/html';
import { flushInventory, inventoryOf, settle } from '../testing/inventory';
import { flushMine, mineOf } from '../testing/mine';
import { MINE_URL } from '../services/mine.service';
import { itemResponse } from '../testing/item';
import { ASH_SESSION, storeSession } from '../testing/session';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { BagComponent } from './bag.component';

const CONFIRM = 'app-confirm-dialog [data-confirm]';

describe('BagComponent', () => {
  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    vi.restoreAllMocks();
  });

  async function setup(
    inventory: Partial<Inventory> = {},
    loaded = true,
    workshop: Partial<Workshop> = {},
  ) {
    storeSession(ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(BagComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    if (loaded) {
      await flushInventory(http, inventory);
      await flushWorkshop(http, workshop);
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

  it('describes the chosen item on a phone in a card from the bottom, until it is closed', async () => {
    TestBed.overrideProvider(PHONE_SCREEN, { useValue: () => true });
    const { pick, find, click, text } = await setup({
      pokeballs: [{ id: 'poke-ball', quantity: 2 }],
    });
    await click('[data-section="balls"]');
    expect(find('app-workshop-sheet')).toBeNull();

    await pick('poke-ball');
    expect(text('app-workshop-sheet h2')).toBe('Item description');
    expect(text('[data-detail-sheet] h3')).toBe('Poké Ball');
    expect(find('[data-detail-sheet] [data-description]')).not.toBeNull();

    await click('app-workshop-sheet [data-close-x]');
    expect(find('app-workshop-sheet')).toBeNull();
    expect(find('[data-item="poke-ball"] [aria-pressed="true"]')).toBeNull();
  });

  it('starts on the materials, empty without any', async () => {
    const { find, text, rows, main } = await setup();

    expect(find('[data-section="materials"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(rows()).toEqual([]);
    expect(text('[data-empty] h3')).toBe('You have no materials');
    expect(find('[data-empty] a')!.getAttribute('href')).toBe('/shop');
    expect(text('[data-choose]')).toBe(
      'When you have something here, its description will show in this panel.',
    );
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
  const WORKSHOP: Partial<Workshop> = {
    materials: [
      { itemId: 'copper', quantity: 5 },
      { itemId: 'red-apricorn', quantity: 2 },
    ],
    recipeItems: [
      { itemId: 'recipe-great-ball', quantity: 1 },
      { itemId: 'recipe-poke-ball', quantity: 1 },
    ],
  };

  it('lists the materials and the recipes with their pictures and descriptions', async () => {
    const { http, rows, pick, text, find, fixture, main } = await setup({}, true, WORKSHOP);

    expect(rows()).toEqual(['red-apricorn', 'copper', 'recipe-great-ball', 'recipe-poke-ball']);
    // As cards in a grid
    expect(find('ul')!.classList).toContain('item-grid');
    expect(find('[data-item="copper"] button')!.classList).toContain('flex-col');
    expect(find('[data-item="copper"] img')!.getAttribute('src')).toBe('/assets/items/copper.png');
    expect(find('[data-item="recipe-great-ball"] img')!.getAttribute('src')).toBe(
      '/assets/items/recipe.png',
    );
    expect(snapshotHtml(main())).toMatchSnapshot();

    await pick('copper');
    expect(text('[data-description]')).toContain('A common material from the mine');
    expect(find('[data-use]')).toBeNull();
    expect(find('[data-drop]')).not.toBeNull();

    await pick('red-apricorn');
    http.expectOne(`${ITEM_URL}/red-apricorn`).flush(itemResponse(['en', 25, 'A red apricorn.']));
    await fixture.whenStable();
    expect(text('[data-description]')).toBe('A red apricorn.');

    await pick('recipe-great-ball');
    expect(text('[data-description]')).toBe('A recipe that unlocks the Great Ball.');
    expect(find<HTMLButtonElement>('[data-use]')!.disabled).toBe(false);

    await pick('recipe-poke-ball');
    expect(text('[data-note]')).toBe('You have already unlocked this recipe.');
    expect(find<HTMLButtonElement>('[data-use]')!.disabled).toBe(true);
  });

  it('uses a recipe from the bag, which unlocks it', async () => {
    const { http, pick, click, rows, answer, toasts } = await setup({}, true, WORKSHOP);

    await pick('recipe-great-ball');
    await click('[data-use]');
    await answer();
    http
      .expectOne(`${WORKSHOP_URL}/recipes/great-ball/unlock`)
      .flush({ unlockedRecipes: ['poke-ball', 'great-ball'] });
    await answer();
    http.expectOne(WORKSHOP_URL).flush(workshopOf());
    await answer();

    expect(toasts()).toEqual([[true, 'Recipe unlocked: Great Ball.']]);
    expect(rows()).toEqual([]);
  });

  it('throws materials away and asks what is left of them', async () => {
    const { http, pick, click, rows, answer, toasts } = await setup({}, true, WORKSHOP);

    await pick('copper');
    await click('[data-drop]');
    await click(CONFIRM);
    await answer();
    const discard = http.expectOne(`${INVENTORY_URL}/discard`);
    expect(discard.request.body).toEqual({ itemId: 'copper', quantity: 1 });
    discard.flush(inventoryOf());
    await answer();
    http
      .expectOne(WORKSHOP_URL)
      .flush(workshopOf({ materials: [{ itemId: 'iron', quantity: 1 }] }));
    await answer();

    expect(rows()).toEqual(['iron']);
    expect(toasts()).toEqual([[true, expect.stringContaining('Copper')]]);
  });

  it('lists the pickaxes owned with the keys and equips another one', async () => {
    const { http, click, pick, rows, answer, toasts, find } = await setup();

    await click('[data-section="keys"]');
    await flushMine(http);
    await answer();
    expect(rows().slice(0, 2)).toEqual(['wood', 'copper']);
    await pick('wood');
    await click('[data-use]');
    http.expectOne(`${MINE_URL}/pickaxe`).flush(mineOf({ equipped: 'wood' }));
    await answer();
    expect(toasts()).toEqual([[true, 'You equipped the Wooden pickaxe.']]);
    expect(find('[data-description]')!.textContent).toBe('What you dig with in the Mine.');
  });
});
