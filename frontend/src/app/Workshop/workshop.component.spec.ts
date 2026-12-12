import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Inventory } from '../models/inventory.model';
import { Workshop } from '../models/workshop.model';
import { AuthDialogService } from '../services/auth-dialog.service';
import { INVENTORY_URL } from '../services/inventory.service';
import { WALLET_URL } from '../services/wallet.service';
import { WORKSHOP_URL } from '../services/workshop.service';
import { ToastService } from '../shared/Toast/toast.service';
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
  ) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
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
    const count = (slot: number) => text(`[data-slot="${slot}"] [data-count]`);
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
    };
  }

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

  it('places the material dragged onto a slot', async () => {
    const { fixture, find, count } = await setup();
    const row = find('[data-material="copper"]')!;
    const slot = find('[data-slot="4"]')!;
    const over = () => {
      const event = new Event('dragover', { cancelable: true });
      slot.dispatchEvent(event);
      return event.defaultPrevented;
    };

    expect(over()).toBe(false);
    row.dispatchEvent(new Event('dragstart'));
    expect(over()).toBe(true);
    slot.dispatchEvent(new Event('drop', { cancelable: true }));
    await fixture.whenStable();
    expect(count(4)).toBe('1');

    row.dispatchEvent(new Event('dragstart'));
    row.dispatchEvent(new Event('dragend'));
    slot.dispatchEvent(new Event('drop', { cancelable: true }));
    await fixture.whenStable();
    expect(count(4)).toBe('1');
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

  it('asks visitors to log in', async () => {
    const { http, find, click } = await setup(null, {}, false);
    const open = vi.spyOn(TestBed.inject(AuthDialogService), 'open');

    await click('[data-guest] button');

    http.expectNone(WORKSHOP_URL);
    expect(find('[data-slot]')).toBeNull();
    expect(open).toHaveBeenCalled();
  });
});
