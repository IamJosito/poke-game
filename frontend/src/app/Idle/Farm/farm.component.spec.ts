import { accessNavigation } from '../../testing/access';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Farm } from '../../models/farm.model';
import { CAPTURES_URL, COPIES_URL } from '../../services/capture.service';
import { FARM_URL } from '../../services/farm.service';
import { INVENTORY_URL } from '../../services/inventory.service';
import { POKEMON_LIST_URL } from '../../services/pokemon.service';
import { WALLET_URL } from '../../services/wallet.service';
import { NO_MOTION } from '../../shared/reduced-motion';
import { ToastService } from '../../shared/Toast/toast.service';
import { AuthStore } from '../../store/auth.store';
import { copyOf } from '../../testing/captures';
import { farmOf, flushFarm } from '../../testing/farm';
import { snapshotHtml } from '../../testing/html';
import { inventoryOf, settle } from '../../testing/inventory';
import { pokemonListResponse } from '../../testing/pokemon';
import { SoundService } from '../../sound/sound.service';
import { ASH_SESSION, storeSession } from '../../testing/session';
import {
  BAG_LINGER_MS,
  FarmComponent,
  FLIGHT_MS,
  SPIT_MS,
  STAGGER_MS,
  WHISTLE_MS,
} from './farm.component';

describe('FarmComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const copy = (id: number, box: number, slot: number, working = false) =>
    copyOf({ id, pokemonId: 1, box, slot, working, shiny: id === 2 });

  async function setup({ farm = {} as Partial<Farm>, loggedIn = true, reducedMotion = true } = {}) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NO_MOTION, useValue: () => reducedMotion },
      ],
    });
    const fixture = TestBed.createComponent(FarmComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    if (loggedIn) {
      await flushFarm(http, farm);
    }
    await settle();
    http.match(INVENTORY_URL).forEach((r) => r.flush(inventoryOf()));
    http.match(POKEMON_LIST_URL).forEach((r) => r.flush(pokemonListResponse('bulbasaur')));
    http.match(WALLET_URL).forEach((r) => r.flush({ pokedollars: 0, shinyTokens: 0 }));
    http.match(CAPTURES_URL).forEach((r) => r.flush({ captures: [] }));
    TestBed.tick();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    /** Answers are promises and change detection is by hand, so it also works with fake timers */
    const render = async () => {
      await settle();
      await settle();
      TestBed.tick();
      fixture.detectChanges();
    };
    const click = async (selector: string) => {
      find(selector)!.click();
      await render();
    };
    const toasts = () =>
      TestBed.inject(ToastService)
        .toasts()
        .map(({ ok, message }) => [ok, message]);
    const main = () => find('main')!;
    return { fixture, element, http, find, text, click, render, toasts, main };
  }

  const collection = (ids: string[], farm: Partial<Farm> = {}) => ({
    collected: ids.map((itemId) => ({ itemId, quantity: 3 })),
    farm: farmOf(farm),
  });

  it('asks visitors to log in', async () => {
    const { find, click, http, main } = await setup({ loggedIn: false });

    expect(snapshotHtml(main())).toMatchSnapshot();
    const navigate = accessNavigation();
    await click('[data-guest] button');
    expect(navigate).toHaveBeenLastCalledWith('/login');
    expect(find('[data-bag]')).toBeNull();
    http.expectNone(FARM_URL);
  });

  it('shows the trees and who works', async () => {
    const { main, text } = await setup();

    expect(text('[data-collect-all]')).toBe('Collect all (2)');
    expect(text('[data-time]')).toBe('Each apricorn takes 40 min (45 − 5)');
    expect(snapshotHtml(main())).toMatchSnapshot();
  });

  it('offers to try again when it could not load', async () => {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(FarmComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    await settle();
    fixture.detectChanges();
    expect(element.querySelector('[data-loading]')).not.toBeNull();

    http.expectOne(FARM_URL).flush(null, { status: 500, statusText: 'Error' });
    await settle();
    http.match(INVENTORY_URL).forEach((r) => r.flush(inventoryOf()));
    await settle();
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('[data-failed] button')!.click();

    await flushFarm(http);
    fixture.detectChanges();
    expect(element.querySelector('[data-collect-all]')).not.toBeNull();
  });

  it('loads again when the tab comes back', async () => {
    const { http } = await setup();

    document.dispatchEvent(new Event('visibilitychange'));
    await flushFarm(http);

    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    http.expectNone(FARM_URL);
  });

  it('flies the apricorn to the bag and then says what it gave', async () => {
    vi.useFakeTimers();
    const { element, find, click, render, toasts, http } = await setup({ reducedMotion: false });

    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const played = () => play.mock.calls.map(([effect]) => effect);

    await click('[data-tree="0"] [data-collect]');
    http.expectOne(`${FARM_URL}/trees/0/collect`).flush(collection(['red-apricorn']));
    await render();
    play.mockClear();
    await vi.advanceTimersByTimeAsync(SPIT_MS);
    expect(played()).toEqual(['apricornPop']);
    expect(element.querySelectorAll('[data-flight]')).toHaveLength(1);
    expect(find('[data-tree="0"] .tree-shake')).not.toBeNull();
    expect(find('[data-bag]')!.classList).not.toContain('opacity-0');
    expect(toasts()).toEqual([]);

    await vi.advanceTimersByTimeAsync(FLIGHT_MS - WHISTLE_MS - SPIT_MS);
    expect(played()).toEqual(['apricornPop', 'bagDrop']);
    await vi.advanceTimersByTimeAsync(WHISTLE_MS);
    await render();
    expect(toasts()).toEqual([[true, 'Red: +3 apricorns']]);
    expect(find('[data-bag] .bag-bounce')).not.toBeNull();

    await vi.advanceTimersByTimeAsync(BAG_LINGER_MS);
    await render();
    expect(element.querySelectorAll('[data-flight]')).toHaveLength(0);
    expect(find('[data-bag]')!.classList).toContain('opacity-0');
  });

  it('collects every tree one after another and lists what they gave', async () => {
    vi.useFakeTimers();
    const { element, find, text, click, render, http } = await setup({ reducedMotion: false });

    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const played = () => play.mock.calls.map(([effect]) => effect);

    await click('[data-collect-all]');
    http.expectOne(`${FARM_URL}/collect`).flush(collection(['red-apricorn', 'blue-apricorn']));
    await render();
    expect(element.querySelectorAll('[data-flight]')).toHaveLength(2);

    await vi.advanceTimersByTimeAsync(FLIGHT_MS);
    await render();
    expect(find('app-collected-dialog')).toBeNull();

    await vi.advanceTimersByTimeAsync(STAGGER_MS);
    await render();
    expect(text('[data-total]')).toBe('Total+6');
    expect(played().filter((effect) => effect !== 'select')).toEqual([
      'apricornPop',
      'apricornPop',
      'bagDrop',
      'bagDrop',
      'reward',
    ]);
    expect(snapshotHtml(find('app-collected-dialog')!)).toMatchSnapshot();

    await click('app-collected-dialog [data-keep]');
    expect(find('app-collected-dialog')).toBeNull();
  });

  it('closes the list of what was collected with Escape or its cross', async () => {
    const { find, click, render, http } = await setup();
    const open = async () => {
      await click('[data-collect-all]');
      http.expectOne(`${FARM_URL}/collect`).flush(collection(['red-apricorn']));
      await render();
    };

    await open();
    find('app-collected-dialog dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await render();
    expect(find('app-collected-dialog')).toBeNull();

    await open();
    await click('app-collected-dialog [data-close-x]');
    expect(find('app-collected-dialog')).toBeNull();
  });

  it('says when there was nothing to collect', async () => {
    const { click, render, toasts, http } = await setup();

    await click('[data-collect-all]');
    http.expectOne(`${FARM_URL}/collect`).flush(collection([]));
    await render();
    await click('[data-tree="0"] [data-collect]');
    http
      .expectOne(`${FARM_URL}/trees/0/collect`)
      .flush(null, { status: 409, statusText: 'Conflict' });
    await flushFarm(http);
    await render();

    expect(toasts()).toHaveLength(2);
    expect(toasts()[0][0]).toBe(false);
  });

  it('takes a Pokémon out, and says when it could not', async () => {
    const { click, render, toasts, http, find } = await setup();

    await click('[data-remove]');
    http.expectOne(`${FARM_URL}/workers/1`).flush(null, { status: 404, statusText: 'Missing' });
    await flushFarm(http);
    await render();
    expect(toasts()).toEqual([[false, 'The Pokémon could not be taken out']]);

    await click('[data-remove]');
    http.expectOne(`${FARM_URL}/workers/1`).flush(farmOf({ workers: [] }));
    await render();
    expect(find('[data-worker]')).toBeNull();
  });

  it('sends the Pokémon chosen in the Box, up to the room left', async () => {
    const { element, find, text, click, render, toasts, http } = await setup({
      farm: { maxWorkers: 3 },
    });
    const openBox = async () => {
      await click('[data-add-slot]');
      http.expectOne(COPIES_URL).flush({
        copies: [copy(1, 1, 0, true), copy(2, 1, 1), copy(3, 1, 2), copy(4, 1, 3), copy(5, 2, 0)],
        boxSize: 30,
        boxes: 40,
      });
      await new Promise((resolve) => setTimeout(resolve));
      await render();
    };
    await openBox();
    const option = (id: number) => find<HTMLButtonElement>(`[data-copy="${id}"]`)!;

    expect(option(1).disabled).toBe(true);
    await click('[data-copy="2"]');
    await click('[data-copy="3"]');
    await click('[data-copy="4"]');
    expect(text('app-add-workers [data-count]')).toBe('2 of 2 chosen');
    expect(option(4).getAttribute('aria-pressed')).toBe('false');
    await click('[data-copy="3"]');
    await click('[data-copy="3"]');
    option(4).dispatchEvent(new Event('pointerenter'));
    option(2).dispatchEvent(new Event('focus'));
    await render();
    expect(snapshotHtml(find('app-add-workers')!)).toMatchSnapshot();

    await click('app-add-workers [data-next]');
    expect(text('app-add-workers [data-box-name]')).toMatch(/^Box 2 \/ \d+$/);
    await click('app-add-workers [data-previous]');

    await click('app-add-workers [data-add]');
    const request = http.expectOne(`${FARM_URL}/workers`);
    expect(request.request.body).toEqual({ copyIds: [2, 3] });
    request.flush(null, { status: 409, statusText: 'Conflict' });
    await flushFarm(http);
    http.match(COPIES_URL);
    await render();
    expect(toasts()).toEqual([[false, 'The Pokémon could not be added']]);
    expect(element.querySelector('app-add-workers')).toBeNull();
  });

  it('closes the Box without sending anyone', async () => {
    const { find, click, render, http } = await setup();

    await click('[data-add-slot]');
    await click('app-add-workers [data-cancel]');
    expect(find('app-add-workers')).toBeNull();

    await click('[data-add-slot]');
    find('app-add-workers dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await render();
    expect(find('app-add-workers')).toBeNull();
    http.expectNone(`${FARM_URL}/workers`);
  });

  describe('with the upgrades of the shiny token shop', () => {
    it('shows the faster times, room for eight and that the trees collect themselves', async () => {
      const { main, text, element } = await setup({
        farm: { maxWorkers: 8, secondsPerTree: 1920, fasterPercent: 25, autoHarvest: true },
      });

      expect(text('[data-time]')).toBe('Each apricorn takes 32 min (36 − 4)');
      expect(text('[data-worker="1"] .pg-tag')).toBe('−4 min');
      expect(element.querySelectorAll('[data-add-slot]')).toHaveLength(7);
      expect(snapshotHtml(main())).toMatchSnapshot();
    });

    it('asks again when a tree that collects itself gets ready', async () => {
      vi.useFakeTimers();
      const { http } = await setup({ farm: { autoHarvest: true } });

      await vi.advanceTimersByTimeAsync(199_000);
      http.expectNone(FARM_URL);
      await vi.advanceTimersByTimeAsync(1_000);

      http.expectOne(FARM_URL).flush(farmOf({ autoHarvest: true }));
    });

    it('does not ask by itself without the automatic harvest', async () => {
      vi.useFakeTimers();
      const { http } = await setup();

      await vi.advanceTimersByTimeAsync(700_000);

      http.expectNone(FARM_URL);
    });
  });
});
