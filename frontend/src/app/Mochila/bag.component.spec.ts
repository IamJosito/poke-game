import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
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
import { GlobalItemId } from '../models/global-item.model';
import { GLOBAL_ITEMS_URL } from '../services/global-item.service';
import { candiesOf, flushCandies } from '../testing/candy';
import { flushGlobalItems, globalItemsOf } from '../testing/global-items';
import { snapshotHtml } from '../testing/html';
import { flushInventory, inventoryOf, settle } from '../testing/inventory';
import { flushMine, mineOf } from '../testing/mine';
import { MINE_URL } from '../services/mine.service';
import { PokemonCopy } from '../models/capture.model';
import { COPIES_URL } from '../services/capture.service';
import { HELD_ITEMS_URL } from '../services/held-item.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { AuthStore } from '../store/auth.store';
import { loadHeldItems } from '../catalog/held-items';
import { flushHeldItems, heldItemsOf, TRIO } from '../testing/held-items';
import { itemResponse } from '../testing/item';
import { ASH_SESSION, storeSession } from '../testing/session';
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
    {
      copies = [] as PokemonCopy[],
      items = {} as Record<string, number>,
      phone = false,
      section = '',
    } = {},
  ) {
    storeSession(ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PHONE_SCREEN, useValue: () => phone },
        ...(section
          ? [
              {
                provide: ActivatedRoute,
                useValue: { snapshot: { queryParamMap: convertToParamMap({ section }) } },
              },
            ]
          : []),
      ],
    });
    await loadHeldItems();
    const fixture = TestBed.createComponent(BagComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    flushHeldItems(http, copies, items);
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

  it('opens in the section the link asks for, also on phones', async () => {
    const { text } = await setup(
      {},
      true,
      {},
      { phone: true, section: 'objects', items: { leftovers: 1 } },
    );

    expect(text('[data-section][aria-pressed="true"]')).toBe('Items');
  });

  it('keeps one card for the description, with or without a chosen item', async () => {
    const { pick, find, click, text } = await setup({
      pokeballs: [{ id: 'poke-ball', quantity: 2 }],
    });
    await click('[data-section="balls"]');
    const card = find('[data-detail]')!;
    const size = card.className;
    expect(find('[data-detail] [data-choose]')).not.toBeNull();

    await pick('poke-ball');

    expect(find('[data-detail]')!.className).toBe(size);
    expect(text('[data-detail] h2')).toBe('Poké Ball');
  });

  it('starts on the materials, empty without any', async () => {
    const { find, text, rows, main } = await setup();

    expect(find('[data-section="materials"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(rows()).toEqual([]);
    expect(text('[data-empty] h2')).toBe('You have no materials');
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
    expect(text('[data-capture-use] [data-description]')).toBe(
      'Wild Pokémon run away less often. It lasts 3 min in the tall grass.',
    );
    expect(text('[data-battle-text]')).toContain('paralysis');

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
    expect(text('[data-capture-use] [data-description]')).toContain(
      'Using another berry replaces the one working.',
    );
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
    await click('app-confirm-dialog .pg-lt');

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
    // As slots in a grid
    expect(find('[data-item="copper"] button')!.classList).toContain('pg-slot');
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

  /** Bulbasaur holds the Leftovers, and Ivy a Sitrus Berry */
  const HOLDERS: PokemonCopy[] = [
    { ...TRIO[0], heldItem: 'leftovers' },
    { ...TRIO[1], heldItem: 'sitrus-berry' },
    TRIO[2],
  ];
  const ITEMS = { magnet: 1, 'choice-scarf': 1, 'sitrus-berry': 2 };

  it('lists the items to hold, the held ones first, by family', async () => {
    const { click, rows, text, find, pick, main } = await setup(
      {},
      true,
      {},
      {
        copies: HOLDERS,
        items: ITEMS,
      },
    );
    await click('[data-section="objects"]');

    // The berries stay in their section
    expect(rows()).toEqual(['leftovers', 'magnet', 'choice-scarf']);
    expect(find('[data-item="leftovers"] [data-holder]')!.title).toBe('Held by Bulbasaur');
    expect(find('[data-item="magnet"] [data-holder]')).toBeNull();
    await pick('leftovers');
    expect(text('[data-detail] h2')).toBe('Leftovers');
    expect(text('[data-kind]')).toBe('Rare');
    expect(text('[data-held-by]')).toContain('Bulbasaur');
    expect(find('[data-drop]')).toBeNull();
    expect(text('app-bag-team [data-member="2"]')).toContain('Sitrus Berry');
    expect(snapshotHtml(main())).toMatchSnapshot();

    // A rare one only shows with the rare ones, whatever its family is
    await click('[data-filter="support"]');
    expect(rows()).toEqual([]);
    expect(find('[data-filtered-out]')).not.toBeNull();
    await click('[data-filter="rare"]');
    expect(rows()).toEqual(['leftovers', 'choice-scarf']);
    await click('[data-filter="boosters"]');
    expect(rows()).toEqual(['magnet']);
  });

  it('gives an item to another Pokémon, after saying who loses what', async () => {
    const { http, click, pick, text, find, answer, toasts } = await setup(
      {},
      true,
      {},
      {
        copies: HOLDERS,
        items: ITEMS,
      },
    );
    await click('[data-section="objects"]');
    await pick('leftovers');
    await click('[data-detail] [data-equip]');

    const row = (id: number) => find<HTMLButtonElement>(`app-equip-dialog [data-copy="${id}"]`)!;
    expect(row(1).disabled).toBe(true);
    expect(text('app-equip-dialog [data-copy="1"] [data-reason]')).toBe('Already holds it');
    expect(text('app-equip-dialog [data-summary]')).toBe(
      'Leftovers goes from Bulbasaur to Ivy. Its Sitrus Berry goes back to the Bag.',
    );
    expect(snapshotHtml(find('app-equip-dialog')!)).toMatchSnapshot();
    await click('[data-place="box"]');
    expect(row(1)).toBeNull();
    expect(text('app-equip-dialog [data-summary]')).toBe(
      'Leftovers goes from Bulbasaur to Venusaur.',
    );

    await click('app-equip-dialog [data-equip]');
    const after = [TRIO[0], HOLDERS[1], { ...TRIO[2], heldItem: 'leftovers' }];
    http.expectOne(`${COPIES_URL}/3/held-item`).flush(after[2]);
    await answer().catch(() => undefined);
    http.expectOne(HELD_ITEMS_URL).flush(heldItemsOf(after, ITEMS));
    await flushInventory(http);
    await answer();

    expect(find('app-equip-dialog')).toBeNull();
    expect(text('[data-held-by]')).toContain('Venusaur');
    expect(text('app-bag-team [data-member="1"]')).toContain('No item');
    expect(toasts()).toEqual([[true, 'Venusaur holds Leftovers.']]);
  });

  it('does not let the team repeat an item, and says why when the server refuses', async () => {
    const { http, click, pick, text, find, fixture } = await setup(
      {},
      true,
      {},
      {
        copies: HOLDERS,
        items: ITEMS,
      },
    );
    await click('[data-section="berries"]');
    await pick('sitrus-berry');
    // It does nothing when catching
    expect(find('[data-capture-use]')).toBeNull();
    await click('[data-battle-use] [data-equip]');
    expect(text('app-equip-dialog [data-copy="1"] [data-reason]')).toBe('In the team');
    expect(find('app-equip-dialog .pg-sel')).toBeNull();

    await click('[data-place="box"]');
    await click('app-equip-dialog [data-equip]');
    http
      .expectOne(`${COPIES_URL}/3/held-item`)
      .flush({ error: '', code: 'ITEM_REPEATED' }, { status: 409, statusText: 'Conflict' });
    await settle();
    flushHeldItems(http, HOLDERS, ITEMS);
    await flushInventory(http);
    await fixture.whenStable();
    expect(text('app-equip-dialog [role="alert"]')).toBe(
      'Another Pokémon of the team already holds that item, and a team cannot repeat it.',
    );
  });

  it('leaves the global items out of the ones to equip', async () => {
    const { click, find } = await setup(
      {},
      true,
      {},
      { copies: HOLDERS, items: { ...ITEMS, 'lucky-egg': 1, 'amulet-coin': 1 } },
    );
    await click('[data-section="objects"]');

    expect(find('[data-item="leftovers"]')).not.toBeNull();
    expect(find('[data-item="lucky-egg"]')).toBeNull();
    expect(find('[data-item="amulet-coin"]')).toBeNull();
  });

  it('takes an item off its Pokémon', async () => {
    const { http, click, pick, find, answer, toasts } = await setup(
      {},
      true,
      {},
      {
        copies: HOLDERS,
        items: ITEMS,
      },
    );
    await click('[data-section="objects"]');
    await pick('leftovers');
    find('[data-take-off]')!.click();
    const request = http.expectOne(`${COPIES_URL}/1/held-item`);
    expect(request.request.body).toEqual({ itemId: null });
    request.flush(TRIO[0]);
    await settle();
    flushHeldItems(http, [TRIO[0], HOLDERS[1], TRIO[2]], { ...ITEMS, leftovers: 1 });
    await flushInventory(http);
    await answer();

    expect(toasts()).toEqual([[true, 'Leftovers goes back to the Bag.']]);
    expect(find('[data-held-by]')).toBeNull();
    expect(find('[data-detail] [data-take-off]')).toBeNull();
  });

  it('explains why the item of a reserved Pokémon stays', async () => {
    const { click, pick, find, text } = await setup(
      {},
      true,
      {},
      {
        copies: [{ ...TRIO[2], heldItem: 'leftovers', reserved: true }],
      },
    );
    await click('[data-section="objects"]');
    await pick('leftovers');

    expect(find<HTMLButtonElement>('[data-detail] [data-equip]')!.disabled).toBe(true);
    expect(find<HTMLButtonElement>('[data-take-off]')!.disabled).toBe(true);
    expect(text('[data-reserved]')).toContain('waits for the answer of a friend');
  });

  it('shows the sections in two pages on phones', async () => {
    const { click, find, pick, element, main } = await setup(
      {},
      true,
      {},
      {
        copies: HOLDERS,
        items: ITEMS,
        phone: true,
      },
    );
    const sections = () =>
      [...element.querySelectorAll('[data-section]')].map((tab) =>
        tab.getAttribute('data-section'),
      );
    expect(sections()).toEqual(['materials', 'balls', 'berries']);

    await click('[data-turn-sections]');
    expect(sections()).toEqual(['objects', 'keys', 'others']);
    expect(find('[data-section="objects"]')!.getAttribute('aria-pressed')).toBe('true');
    await pick('leftovers');
    expect(snapshotHtml(main())).toMatchSnapshot();
    await click('[data-turn-sections]');
    expect(sections()).toEqual(['materials', 'balls', 'berries']);
  });

  describe('the global items', () => {
    async function others(owned: GlobalItemId[], disabled: GlobalItemId[] = []) {
      const screen = await setup({}, true, {}, { section: 'others' });
      await flushGlobalItems(screen.http, globalItemsOf(owned, disabled));
      await screen.fixture.whenStable();
      const switchOf = (id: GlobalItemId) =>
        screen.element.querySelector<HTMLElement>(`[data-item="${id}"] [role="switch"]`)!;
      const flip = async (id: GlobalItemId) => {
        switchOf(id).click();
        await screen.fixture.whenStable();
      };
      const main = () => screen.element.querySelector<HTMLElement>('app-other-items')!;
      return { ...screen, switchOf, flip, main };
    }

    it('lists those owned, each one with its switch', async () => {
      const { rows, switchOf, main } = await others(
        ['exp-share', 'lucky-egg', 'amulet-coin'],
        ['amulet-coin'],
      );

      expect(rows()).toEqual(['exp-share', 'lucky-egg', 'amulet-coin']);
      expect(switchOf('exp-share').getAttribute('aria-checked')).toBe('true');
      expect(switchOf('amulet-coin').getAttribute('aria-checked')).toBe('false');
      expect(snapshotHtml(main())).toMatchSnapshot();
    });

    it('leaves out those not owned, and says when there are none', async () => {
      const { rows, main } = await others([]);

      expect(rows()).toEqual([]);
      expect(snapshotHtml(main())).toMatchSnapshot();
    });

    it('lists the Rare Candies first, with how many there are, and opens their dialog', async () => {
      const { rows, main, http, fixture, element } = await others(['exp-share']);
      await flushCandies(http, candiesOf({ quantity: 8 }));
      await fixture.whenStable();

      expect(rows()).toEqual(['rare-candy', 'exp-share']);
      expect(snapshotHtml(main())).toMatchSnapshot();

      element.querySelector<HTMLElement>('[data-use-candy]')!.click();
      await fixture.whenStable();
      expect(element.querySelector('app-candy-dialog')).not.toBeNull();
      await flushCandies(http, candiesOf({ quantity: 8 }));
      element.querySelector<HTMLElement>('app-candy-dialog [data-cancel]')!.click();
      await fixture.whenStable();
      expect(element.querySelector('app-candy-dialog')).toBeNull();
    });

    it('has no hint about the whole team with candies alone', async () => {
      const { rows, main, http, fixture } = await others([]);
      await flushCandies(http, candiesOf({ quantity: 1 }));
      await fixture.whenStable();

      expect(rows()).toEqual(['rare-candy']);
      expect(snapshotHtml(main())).toMatchSnapshot();
    });

    it('turns one off at once', async () => {
      const { http, flip, switchOf } = await others(['exp-share']);

      await flip('exp-share');
      expect(switchOf('exp-share').getAttribute('aria-checked')).toBe('false');

      const request = http.expectOne(`${GLOBAL_ITEMS_URL}/exp-share`);
      expect(request.request.body).toEqual({ enabled: false });
      request.flush(globalItemsOf(['exp-share'], ['exp-share']));
      await settle();
      expect(switchOf('exp-share').getAttribute('aria-checked')).toBe('false');
    });

    it('goes back and says so when the server fails', async () => {
      const { http, fixture, flip, switchOf, main } = await others(['lucky-egg']);

      await flip('lucky-egg');
      http
        .expectOne(`${GLOBAL_ITEMS_URL}/lucky-egg`)
        .flush({}, { status: 500, statusText: 'Error' });
      await settle();
      await fixture.whenStable();

      expect(switchOf('lucky-egg').getAttribute('aria-checked')).toBe('true');
      expect(TestBed.inject(ToastService).toasts()[0].ok).toBe(false);
      expect(snapshotHtml(main())).toMatchSnapshot();
    });

    it('keeps the last press when two are on their way', async () => {
      const { http, flip, switchOf } = await others(['lucky-egg']);

      await flip('lucky-egg');
      await flip('lucky-egg');
      http
        .expectOne(`${GLOBAL_ITEMS_URL}/lucky-egg`)
        .flush(globalItemsOf(['lucky-egg'], ['lucky-egg']));
      await settle();
      expect(switchOf('lucky-egg').getAttribute('aria-checked')).toBe('true');

      http.expectOne(`${GLOBAL_ITEMS_URL}/lucky-egg`).flush(globalItemsOf(['lucky-egg']));
      await settle();
      expect(switchOf('lucky-egg').getAttribute('aria-checked')).toBe('true');
    });

    it('can be asked for again when they could not be loaded', async () => {
      const { http, fixture, element, rows } = await setup({}, true, {}, { section: 'others' });
      await settle();
      http.expectOne(GLOBAL_ITEMS_URL).flush({}, { status: 500, statusText: 'Error' });
      await settle();
      await fixture.whenStable();

      element.querySelector<HTMLElement>('app-other-items [data-retry]')!.click();
      await flushGlobalItems(http, globalItemsOf(['exp-share']));
      await fixture.whenStable();

      expect(rows()).toEqual(['exp-share']);
    });
  });

  it('goes to the items of the shop when there are none', async () => {
    const { click, find } = await setup();
    await click('[data-section="objects"]');

    expect(find('[data-empty] a')!.getAttribute('href')).toBe('/shop?section=objects');
  });

  it('asks visitors to log in, whatever section the link asks for', async () => {
    storeSession(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ section: 'objects' }) } },
        },
      ],
    });
    const fixture = TestBed.createComponent(BagComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    // The Pokédex is open to them
    flushHeldItems(http);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-section]')).toBeNull();
    expect(element.querySelector('[data-guest]')!.textContent).toContain('Log in to use the Bag.');
    const logIn = vi
      .spyOn(TestBed.inject(AuthStore), 'openLogin')
      .mockImplementation(() => undefined);
    element.querySelector<HTMLButtonElement>('[data-guest] button')!.click();
    expect(logIn).toHaveBeenCalled();
    http.verify();
  });

  it('shows every berry working with «lasting berries», which none replaces', async () => {
    const { pick, click, text, find } = await setup({
      berries: [{ id: 'occa-berry', quantity: 3 }],
      activeBerry: { id: 'rawst-berry', endsAt: '2026-12-12T10:10:00Z', secondsLeft: 582 },
      activeBerries: [
        { id: 'rawst-berry', endsAt: '2026-12-12T10:10:00Z', secondsLeft: 582 },
        { id: 'occa-berry', endsAt: '2026-12-12T10:07:00Z', secondsLeft: 365 },
      ],
    });
    await click('[data-section="berries"]');
    await pick('occa-berry');

    expect(text('[data-capture-use] [data-description]')).toBe(
      'Fire-type Pokémon show up more often.',
    );
    expect(snapshotHtml(find('app-active-berry')!)).toMatchSnapshot();
  });
});
