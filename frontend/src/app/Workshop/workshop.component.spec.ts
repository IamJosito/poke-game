import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Inventory } from '../models/inventory.model';
import { Workshop } from '../models/workshop.model';
import { AuthStore } from '../store/auth.store';
import { INVENTORY_URL } from '../services/inventory.service';
import { WALLET_URL } from '../services/wallet.service';
import { WORKSHOP_URL } from '../services/workshop.service';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { SoundService } from '../sound/sound.service';
import { ToastService } from '../shared/Toast/toast.service';
import { flushGlobalItems, globalItemsOf } from '../testing/global-items';
import { snapshotHtml } from '../testing/html';
import { flushInventory, inventoryOf, settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import {
  flushWorkshop,
  POKE_BALL_MATERIALS,
  POKE_BALL_SLOTS,
  workshopOf,
} from '../testing/workshop';
import { WorkshopComponent } from './workshop.component';

const CRAFT_URL = `${WORKSHOP_URL}/craft`;

describe('WorkshopComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(
    workshop: Partial<Workshop> | null = { materials: POKE_BALL_MATERIALS },
    inventory: Partial<Inventory> = {},
    loggedIn = true,
    phone = false,
  ) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PHONE_SCREEN, useValue: () => phone },
      ],
    });
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    /** The effects heard since the last time it was asked */
    const heard = () => play.mock.calls.splice(0).map(([effect]) => effect);
    const fixture = TestBed.createComponent(WorkshopComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    if (loggedIn && workshop) {
      await settle();
      http.expectOne(WORKSHOP_URL).flush(workshopOf(workshop));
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
    const choose = (id: string) => click(`[data-material="${id}"] button`);
    const press = (slot: number) => click(`[data-slot="${slot}"]`);
    const layPokeBall = async (times = 1) => {
      for (const [slot, id] of POKE_BALL_SLOTS) {
        await choose(id);
        for (let time = 0; time < times; time++) {
          await press(slot);
        }
        await choose(id);
      }
    };
    const left = (id: string) => text(`[data-material="${id}"] [data-item-quantity]`);
    const count = (slot: number) => text(`[data-slot="${slot}"] [data-count]`)?.replace('×', '');
    const craftButton = () => find<HTMLButtonElement>('[data-craft]')!;
    const answer = async () => {
      await settle();
      await fixture.whenStable();
    };
    const toasts = () =>
      TestBed.inject(ToastService)
        .toasts()
        .map(({ ok, message }) => [ok, message]);
    const main = () => find('main')!;
    return {
      fixture,
      http,
      element,
      find,
      text,
      click,
      choose,
      press,
      layPokeBall,
      left,
      count,
      craftButton,
      answer,
      toasts,
      main,
      heard,
    };
  }

  it('has a second tab with the throws of the balls, and goes back to the table', async () => {
    const { http, find, click } = await setup();

    await click('[data-segment="throws"]');
    http.match('/api/shop/effects').forEach((request) => request.flush([]));
    http.match('/api/workshop/throws').forEach((request) => request.flush([]));
    await settle();
    expect(find('app-throw-shelf')).not.toBeNull();
    expect(find('[data-slot="0"]')).toBeNull();

    await click('[data-segment="table"]');
    expect(find('app-throw-shelf')).toBeNull();
    expect(find('[data-slot="0"]')).not.toBeNull();
  });

  it('shows an empty table and the materials there are', async () => {
    const { left, craftButton, find, main } = await setup();

    expect(left('red-apricorn')).toBe('×12');
    expect(left('copper')).toBe('×3');
    expect(craftButton().disabled).toBe(true);
    expect(find<HTMLButtonElement>('[data-clear]')!.disabled).toBe(true);
    expect(snapshotHtml(main())).toMatchSnapshot();
  });

  it('places a unit each time, taking it off the list, and shows what the table makes', async () => {
    const { layPokeBall, left, count, text, craftButton, main } = await setup();

    await layPokeBall(2);

    expect(count(1)).toBe('2');
    expect(left('red-apricorn')).toBe('×4');
    expect(left('copper')).toBe('×1');
    expect(text('[data-result-name]')).toBe('Poké Ball');
    expect(text('[data-result-units]')).toBe('8');
    expect(craftButton().disabled).toBe(false);
    expect(snapshotHtml(main())).toMatchSnapshot();
  });

  it('never places more than there is, and gives back what is removed or cleared', async () => {
    const { choose, press, click, left, count } = await setup({
      materials: [
        { itemId: 'copper', quantity: 1 },
        { itemId: 'iron', quantity: 1 },
      ],
    });

    await press(0);
    expect(count(0)).toBeUndefined();
    await choose('copper');
    await press(0);
    await press(1);
    expect(count(1)).toBeUndefined();

    await choose('iron');
    await press(0);
    expect(left('copper')).toBe('×1');
    expect(left('iron')).toBe('×0');

    await click('[data-remove="0"]');
    expect(left('iron')).toBe('×1');

    await press(2);
    await click('[data-clear]');
    expect(left('iron')).toBe('×1');
  });

  describe('dragging', () => {
    afterEach(() => {
      // Missing in the test DOM, so these tests put it there
      Reflect.deleteProperty(document, 'elementFromPoint');
    });

    const pointer = (type: string, x: number, y: number, pointerType = 'mouse') =>
      Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }), {
        pointerType,
      });
    const under = (element: Element | null) =>
      Object.defineProperty(document, 'elementFromPoint', {
        value: () => element,
        configurable: true,
      });

    it('places the material dropped onto a slot, with only its picture under the pointer', async () => {
      const { fixture, find, count } = await setup();
      const material = find('[data-material="copper"]')!;
      const slot = find('[data-slot="4"]')!;
      const ghost = () => document.querySelector<HTMLElement>('[data-drag-ghost]');
      under(slot);

      material.dispatchEvent(pointer('pointerdown', 10, 10));
      document.dispatchEvent(pointer('pointermove', 12, 12));
      await fixture.whenStable();
      expect(ghost()).toBeNull();

      document.dispatchEvent(pointer('pointermove', 90, 60));
      await fixture.whenStable();
      expect(ghost()!.style.left).toBe('90px');
      expect(ghost()!.textContent!.trim()).toBe('');
      expect(slot.classList).toContain('pg-sel');
      expect(document.body.classList).toContain('pg-dragging');

      document.dispatchEvent(pointer('pointerup', 90, 60));
      await fixture.whenStable();
      expect(count(4)).toBe('1');
      expect(ghost()).toBeNull();
      expect(slot.classList).not.toContain('pg-sel');
      expect(document.body.classList).not.toContain('pg-dragging');

      // The click that ends a drag on its own material does not choose it
      material.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }));
      await fixture.whenStable();
      expect(material.classList).not.toContain('pg-sel');
    });

    it('places nothing when it is dropped out of the slots or cancelled', async () => {
      const { fixture, find, count } = await setup();
      const material = find('[data-material="copper"]')!;

      under(find('h1'));
      material.dispatchEvent(pointer('pointerdown', 10, 10));
      document.dispatchEvent(pointer('pointermove', 90, 60));
      document.dispatchEvent(pointer('pointerup', 90, 60));
      under(find('[data-slot="4"]'));
      material.dispatchEvent(pointer('pointerdown', 10, 10));
      document.dispatchEvent(pointer('pointermove', 90, 60));
      document.dispatchEvent(pointer('pointercancel', 90, 60));
      await fixture.whenStable();

      expect(count(4)).toBeUndefined();
    });

    it('lets a finger scroll the list', async () => {
      const { fixture, find } = await setup();
      under(find('[data-slot="4"]'));

      find('[data-material="copper"]')!.dispatchEvent(pointer('pointerdown', 10, 10, 'touch'));
      document.dispatchEvent(pointer('pointermove', 90, 60, 'touch'));
      await fixture.whenStable();

      expect(document.querySelector('[data-drag-ghost]')).toBeNull();
    });
  });

  it('crafts a batch, says so and reloads what there is', async () => {
    const { http, layPokeBall, click, count, left, answer, toasts } = await setup();
    await layPokeBall(1);
    await layPokeBall(1);
    await click('[data-slot="4"]');

    await click('[data-craft]');
    await answer();
    const request = http.expectOne(CRAFT_URL);
    expect(request.request.body.grid[4]).toEqual({ itemId: 'copper', quantity: 2 });
    request.flush({ ballId: 'poke-ball', crafts: 2, units: 8, total: 8 });
    await answer();
    http.expectOne(WORKSHOP_URL).flush(
      workshopOf({
        materials: [
          { itemId: 'red-apricorn', quantity: 4 },
          { itemId: 'copper', quantity: 1 },
        ],
      }),
    );
    await answer();
    http.expectOne(INVENTORY_URL).flush(inventoryOf());
    await answer();

    expect(toasts()).toEqual([[true, 'You crafted 8 × Poké Ball']]);
    expect(count(4)).toBeUndefined();
    expect(left('red-apricorn')).toBe('×4');
    expect(left('copper')).toBe('×1');
  });

  it.each([
    [422, 'Nothing is made with that combination'],
    [409, 'No room for more than 999: you have 0'],
    [500, 'It could not be crafted'],
  ])('says why crafting failed with a %i and keeps the table', async (status, message) => {
    const { http, layPokeBall, click, count, answer, toasts } = await setup(undefined, {
      pokeballs: [],
    });
    await layPokeBall();

    await click('[data-craft]');
    await answer();
    http.expectOne(CRAFT_URL).flush(null, { status, statusText: 'Error' });
    await answer();
    http.expectOne(WORKSHOP_URL).flush(workshopOf({ materials: POKE_BALL_MATERIALS }));
    await answer();
    http.expectOne(INVENTORY_URL).flush(inventoryOf());
    await answer();

    expect(toasts()).toEqual([[false, message]]);
    expect(count(4)).toBe('1');
  });

  it('locks the button over 999 balls and explains it only in a tooltip', async () => {
    const { http, layPokeBall, click, craftButton, main, answer } = await setup(undefined, {
      pokeballs: [{ id: 'poke-ball', quantity: 996 }],
    });
    await layPokeBall();

    expect(craftButton().disabled).toBe(false);
    expect(craftButton().getAttribute('aria-disabled')).toBe('true');
    expect(main().textContent).not.toContain('No room');

    craftButton().dispatchEvent(new Event('mouseenter'));
    await answer();
    expect(document.querySelector('app-tooltip')?.textContent?.trim()).toBe(
      'No room for more than 999: you have 996',
    );
    craftButton().dispatchEvent(new Event('mouseleave'));

    await click('[data-craft]');
    await answer();
    http.expectNone(CRAFT_URL);
  });

  it('unlocks a recipe with its item, once', async () => {
    const { http, click, find, answer, toasts } = await setup({
      recipeItems: [
        { itemId: 'recipe-great-ball', quantity: 2 },
        { itemId: 'recipe-poke-ball', quantity: 1 },
      ],
    });
    expect(find<HTMLButtonElement>('[data-recipe="poke-ball"] [data-use]')!.disabled).toBe(true);

    await click('[data-recipe="great-ball"] [data-use]');
    await answer();
    http
      .expectOne(`${WORKSHOP_URL}/recipes/great-ball/unlock`)
      .flush({ unlockedRecipes: ['poke-ball', 'great-ball'] });
    await answer();
    await flushWorkshop(http, {
      recipeItems: [{ itemId: 'recipe-great-ball', quantity: 1 }],
      unlockedRecipes: ['poke-ball', 'great-ball'],
    });
    await answer();

    expect(toasts()).toEqual([[true, 'Recipe unlocked: Great Ball.']]);
    expect(find<HTMLButtonElement>('[data-recipe="great-ball"] [data-use]')!.disabled).toBe(true);
  });

  it('says there is nothing yet', async () => {
    const { text } = await setup({});

    expect(text('[data-empty]')).toBe('You have no materials or recipes');
  });

  it('is loading until the server answers, and can try again after a failure', async () => {
    const { http, find, click, answer } = await setup(null);
    expect(find('[data-loading]')).not.toBeNull();

    await answer();
    http.expectOne(WORKSHOP_URL).flush(null, { status: 500, statusText: 'Error' });
    await answer();
    // The requests go one after another, and the inventory was waiting
    http.expectOne(INVENTORY_URL).flush(inventoryOf());
    await answer();
    await click('[data-failed] button');
    await answer();
    await flushWorkshop(http);
    await answer();

    expect(find('[data-empty]')).not.toBeNull();
  });

  it('sounds at each step on the table', async () => {
    const { choose, press, click, heard, layPokeBall } = await setup();

    await choose('copper');
    await press(0);
    await press(0);
    await choose('red-apricorn');
    heard();
    await press(0);
    expect(heard()).toEqual(['replace']);

    await click('[data-remove="0"]');
    expect(heard()).toEqual(['withdraw']);
    await press(1);
    heard();
    await click('[data-clear]');
    expect(heard()).toEqual(['withdraw']);

    await choose('red-apricorn');
    await layPokeBall();
    expect(heard().filter((effect) => effect !== 'select')).toEqual([
      'place',
      'place',
      'place',
      'place',
      'place',
      'result',
    ]);
  });

  it('sounds wrong for what makes nothing, keeping the button reachable', async () => {
    const { http, choose, press, click, craftButton, heard } = await setup();
    await choose('copper');
    await press(0);
    heard();

    expect(craftButton().disabled).toBe(false);
    expect(craftButton().getAttribute('aria-disabled')).toBe('true');
    await click('[data-craft]');

    expect(heard()).toEqual(['wrong']);
    http.expectNone(CRAFT_URL);
  });

  it.each([
    [1, ['craft']],
    [2, ['craft', 'craft', 'craftDone']],
    [50, ['craft', 'craft', 'craft', 'craft', 'craft', 'craft', 'craftDone']],
  ])('is heard crafting %i times', async (crafts, effects) => {
    const { http, layPokeBall, click, heard, answer } = await setup();
    await layPokeBall();
    await click('[data-craft]');
    await answer();
    heard();

    http.expectOne(CRAFT_URL).flush({ ballId: 'poke-ball', crafts, units: 4, total: 4 });
    await answer();

    expect(heard()).toEqual(effects);
  });

  it('fills the table from the recipe book, one unit more each time', async () => {
    const { click, count, heard, find } = await setup();
    const fill = 'aside [data-book-recipe="poke-ball"] [data-fill]';

    await click(fill);
    expect(heard()).toEqual(['fill', 'result']);
    await click(fill);
    await click(fill);
    expect(count(4)).toBe('3');
    expect(count(1)).toBe('3');
    heard();

    // Twelve red apricorns are on the table and three coppers: nothing else fits
    await click(fill);
    expect(heard()).toEqual(['wrong']);
    expect(find('app-workshop-sheet')).toBeNull();
  });

  it('opens the recipe book as a sheet, which fills the table and closes', async () => {
    const { click, count, find, heard } = await setup(undefined, {}, true, true);

    await click('[data-open-book]');
    expect(find('[data-open-book]')!.getAttribute('aria-expanded')).toBe('true');
    await click('app-workshop-sheet [data-fill]');
    expect(count(4)).toBe('1');
    expect(find('app-workshop-sheet')).not.toBeNull();
    await click('app-workshop-sheet [data-close-x]');

    expect(find('app-workshop-sheet')).toBeNull();
    expect(heard()).toEqual(['open', 'fill', 'result', 'close']);
  });

  it('picks materials for a slot on phones, staying open until it is closed', async () => {
    const { click, press, count, text, find } = await setup(undefined, {}, true, true);

    await press(4);
    expect(text('[data-picker-slot]')).toBe('Row 2, column 2: empty');
    expect(find('[data-no-recent]')).not.toBeNull();

    await click('[data-all] [data-pick="copper"]');
    await click('[data-all] [data-pick="copper"]');
    expect(count(4)).toBe('2');
    expect(text('[data-picker-slot]')).toBe('Row 2, column 2: Copper, 2');
    await click('[data-all] [data-pick="red-apricorn"]');
    expect(count(4)).toBe('1');
    expect(
      [...document.querySelectorAll<HTMLElement>('[data-recent] [data-pick]')].map(
        (tile) => tile.dataset['pick'],
      ),
    ).toEqual(['red-apricorn', 'copper']);

    await click('[data-empty-slot]');
    expect(count(4)).toBeUndefined();
    await click('app-workshop-sheet [data-close-x]');
    expect(find('app-workshop-sheet')).toBeNull();
  });

  it('asks visitors to log in', async () => {
    const { http, find, click } = await setup(null, {}, false);
    const open = vi
      .spyOn(TestBed.inject(AuthStore), 'openLogin')
      .mockImplementation(() => undefined);

    await click('[data-guest] button');

    http.expectNone(WORKSHOP_URL);
    expect(find('[data-slot]')).toBeNull();
    expect(open).toHaveBeenCalled();
  });

  it('says how many crafts were free with the master workshop', async () => {
    const { http, layPokeBall, click, answer, toasts } = await setup();
    await layPokeBall(1);

    await click('[data-craft]');
    await answer();
    http
      .expectOne(CRAFT_URL)
      .flush({ ballId: 'poke-ball', crafts: 1, units: 4, total: 4, free: 1 });
    await answer();
    http.expectOne(WORKSHOP_URL).flush(workshopOf());
    await answer();

    expect(toasts()).toEqual([[true, 'You crafted 4 × Poké Ball. Free crafts: 1']]);
  });

  describe('the Exp. Share', () => {
    const MATERIALS = [
      { itemId: 'diamond', quantity: 6 },
      { itemId: 'iron', quantity: 10 },
    ];

    async function laid(owned = false) {
      const screen = await setup({ materials: MATERIALS });
      await flushGlobalItems(screen.http, globalItemsOf(owned ? ['exp-share'] : []));
      const slots = ['diamond', 'diamond', 'diamond', 'iron', 'iron', 'iron', 'iron', '', 'iron'];
      for (const [slot, id] of slots.entries()) {
        if (id) {
          await screen.choose(id);
          await screen.press(slot);
          await screen.choose(id);
        }
      }
      return screen;
    }

    it('is crafted once, and asks what there is again', async () => {
      const { http, click, find, text, answer, toasts } = await laid();

      expect(text('[data-result-name]')).toBe('Exp. Share');
      expect(find('[data-result-units]')).toBeNull();
      expect(snapshotHtml(find('[data-result]')!)).toMatchSnapshot();

      await click('[data-craft]');
      http.expectOne(CRAFT_URL).flush({ ballId: 'exp-share', crafts: 1, units: 1, total: 1 });
      await answer();
      await flushWorkshop(http);
      await flushInventory(http);
      await flushGlobalItems(http, globalItemsOf(['exp-share']));

      expect(toasts()).toEqual([[true, 'You crafted 1 × Exp. Share']]);
    });

    it('cannot be crafted again, and says so', async () => {
      const { http, click, find, text, craftButton, heard } = await laid(true);

      expect(text('[data-result] [data-owned]')).toBe('You already have it');
      expect(craftButton().getAttribute('aria-disabled')).toBe('true');
      expect(snapshotHtml(find('[data-result]')!)).toMatchSnapshot();

      heard();
      await click('[data-craft]');
      http.expectNone(CRAFT_URL);
      expect(heard()).toContain('wrong');
    });

    it('says it is already had when the server knew first', async () => {
      const { http, click, answer, toasts } = await laid();

      await click('[data-craft]');
      http
        .expectOne(CRAFT_URL)
        .flush({ max: 1, total: 1 }, { status: 409, statusText: 'Conflict' });
      await answer();

      expect(toasts()).toEqual([[false, 'You already have it']]);
    });
  });
});
