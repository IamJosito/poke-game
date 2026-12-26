import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Generation, GENERATIONS } from '../catalog/generations';
import { loadSpeciesTypes } from '../catalog/pokedex-catalog';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL } from '../services/capture.service';
import { POKEMON_LIST_URL } from '../services/pokemon.service';
import { SoundService } from '../sound/sound.service';
import { CaptureStore } from '../store/capture.store';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { storeSession } from '../testing/session';
import { logOutFromSidebar } from '../testing/sidebar';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { PokedexComponent } from './pokedex.component';
import { capturesOf } from '../testing/captures';
import { PokedexPosition } from './pokedex-position';

describe('PokedexComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    storeSession();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  function setup(captured: number[] = []) {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(PokedexComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf(captured));
    http.expectOne(`${AUTH_URL}/me`).flush({ id: 1, username: 'ash' });
    const element = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      [...element.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
    const load = async (...names: string[]) => {
      http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse(...names));
      // The types of the preview come with the catalog, which is loaded on demand
      await loadSpeciesTypes();
      await fixture.whenStable();
    };
    const heading = () =>
      element
        .querySelector('section')
        ?.querySelector('p, h2')
        ?.parentElement?.textContent?.replace(/\s+/g, ' ')
        .trim();
    const rows = () => [...element.querySelectorAll<HTMLElement>('[role="option"]')];
    const press = async (key: string) => {
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      element.querySelector('[role="listbox"]')!.dispatchEvent(event);
      await fixture.whenStable();
      return event;
    };

    return { fixture, element, http, button, load, heading, rows, press, navigate };
  }

  it('lists every pokemon and shows the first one', async () => {
    const { element, heading, rows, load } = setup([1]);
    expect(element.querySelector('[role="status"]')).not.toBeNull();

    await load('bulbasaur', 'ivysaur');

    expect(rows()).toHaveLength(2);
    expect(heading()).toBe('No. 001 Bulbasaur');
    expect(element.querySelector('[data-testid="caught-count"]')?.textContent).toBe('1 / 2');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('selects a pokemon with a click and hides the undiscovered ones', async () => {
    const { fixture, element, heading, rows, load } = setup([1]);
    await load('bulbasaur', 'ivysaur');

    rows()[1].click();
    await fixture.whenStable();

    expect(heading()).toBe('No. 002 ???');
    expect(rows().map((row) => row.getAttribute('aria-selected'))).toEqual(['false', 'true']);
    expect(element.querySelector('[data-status]')?.textContent?.trim()).toBe('Not caught');
    expect(element.querySelector<HTMLButtonElement>('[data-view]')!.disabled).toBe(true);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('moves through the list with the keyboard without leaving it', async () => {
    const names = Array.from({ length: 12 }, (_, index) => `pokemon${index + 1}`);
    const { heading, load, press } = setup(names.map((_, index) => index + 1));
    await load(...names);
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const visited: string[] = [];

    for (const key of ['ArrowUp', 'ArrowDown', 'PageDown', 'PageDown', 'PageUp', 'End', 'Home']) {
      expect((await press(key)).defaultPrevented).toBe(true);
      visited.push(`${key}: ${heading()}`);
    }

    expect(visited).toMatchSnapshot();
    // A blip for every move, but not against the top of the list
    expect(play.mock.calls).toEqual(Array(5).fill(['cursor']));
    expect((await press('a')).defaultPrevented).toBe(false);
  });

  it('opens the screen of a caught pokemon, and of no other', async () => {
    const { button, load, rows, press, navigate } = setup([1]);
    await load('bulbasaur', 'ivysaur');
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');

    button('View details')!.click();
    await press('Enter');
    rows()[0].dispatchEvent(new MouseEvent('dblclick'));

    expect(navigate.mock.calls).toEqual(Array(3).fill([['/pokedex', 1]]));
    expect(play.mock.calls.flat()).toEqual(['open', 'open', 'open']);

    // An undiscovered Pokémon keeps its secrets
    await press('ArrowRight');
    await press('Enter');
    rows()[1].dispatchEvent(new MouseEvent('dblclick'));
    expect(navigate).toHaveBeenCalledTimes(3);
  });

  it('opens the screen with a tap on a phone, and does nothing for one not caught', async () => {
    TestBed.overrideProvider(PHONE_SCREEN, { useValue: () => true });
    const { load, rows, navigate } = setup([1]);
    await load('bulbasaur', 'ivysaur');
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');

    rows()[1].click();
    expect(navigate).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();

    rows()[0].click();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/pokedex', 1]);
  });

  it('comes back to the pokemon and the place it was left at', async () => {
    const first = setup([1, 2]);
    await first.load('bulbasaur', 'ivysaur');
    first.rows()[1].click();
    const list = first.element.querySelector<HTMLElement>('[role="listbox"]')!;
    list.scrollTop = 40;
    list.dispatchEvent(new Event('scroll'));
    first.fixture.destroy();

    const fixture = TestBed.createComponent(PokedexComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[aria-selected="true"]')?.id).toBe('pokedex-entry-2');
    expect(element.querySelector<HTMLElement>('[role="listbox"]')!.scrollTop).toBe(40);
  });

  it('lets the user retry when the pokemon cannot be loaded', async () => {
    const { fixture, element, http } = setup();

    http.expectOne(POKEMON_LIST_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not load');

    element.querySelector<HTMLButtonElement>('[data-retry]')!.click();
    TestBed.tick();
    http.expectOne(POKEMON_LIST_URL);
  });

  it('lets the user retry when the captures cannot be loaded, and log out', async () => {
    const { fixture, element, http, button, load } = setup();
    await load('bulbasaur');
    TestBed.inject(CaptureStore).reload();
    TestBed.tick();
    http.expectOne(CAPTURES_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('captures');

    button('Retry')!.click();
    TestBed.tick();
    http.expectOne(CAPTURES_URL).flush(capturesOf([]));

    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    logOutFromSidebar(element);
    http.expectOne(`${AUTH_URL}/logout`).flush(null, { status: 204, statusText: 'No Content' });
  });

  describe('with several generations', () => {
    const NAMES = ['bulbasaur', 'ivysaur', 'chikorita', 'bayleef', 'meganium'];
    const TWO: Generation[] = [
      { number: 1, region: 'kanto', first: 1, last: 2 },
      { number: 2, region: 'johto', first: 3, last: 5 },
    ];

    async function open(
      captured: number[],
      names: string[] = NAMES,
      generations: Generation[] = TWO,
    ) {
      TestBed.overrideProvider(GENERATIONS, { useValue: generations });
      const page = setup(captured);
      await page.load(...names);
      return { ...page, ...on(page.fixture) };
    }

    function on(fixture: ComponentFixture<PokedexComponent>) {
      const element = fixture.nativeElement as HTMLElement;
      const trigger = () => element.querySelector<HTMLElement>('[data-select-trigger]');
      const options = () => [...element.querySelectorAll<HTMLElement>('[data-option]')];
      return {
        trigger,
        options,
        ids: () =>
          [...element.querySelectorAll('[data-species]')].map((row) =>
            Number(row.getAttribute('data-species')),
          ),
        title: () => element.querySelector('h2')?.textContent?.trim(),
        count: () => element.querySelector('[data-testid="caught-count"]')?.textContent,
        chosen: () => element.querySelector('[data-species][aria-selected="true"]')?.id,
        choose: async (id: string) => {
          trigger()!.click();
          await fixture.whenStable();
          element.querySelector<HTMLElement>(`[data-option="${id}"]`)!.click();
          await fixture.whenStable();
        },
      };
    }

    async function reopen(fixture: ComponentFixture<PokedexComponent>) {
      fixture.destroy();
      const again = TestBed.createComponent(PokedexComponent);
      await again.whenStable();
      return on(again);
    }

    it('has nothing to choose with a single one, which gives its name to the list', async () => {
      const page = await open([1], NAMES, [TWO[0]]);

      expect(page.trigger()).toBeNull();
      expect(page.title()).toBe('Kanto Pokédex');
      expect(page.ids()).toHaveLength(5);
    });

    it('starts with the national one and shows only the one chosen', async () => {
      const page = await open([1, 3, 4]);
      expect(page.title()).toBe('National Pokédex');
      expect(page.count()).toBe('3 / 5');
      expect(page.ids()).toEqual([1, 2, 3, 4, 5]);

      const list = page.element.querySelector<HTMLElement>('[data-species]')!.parentElement!;
      list.scrollTop = 40;
      list.dispatchEvent(new Event('scroll'));
      await page.choose('2');

      expect(page.trigger()!.textContent!.trim()).toBe('Generation 2 · Johto');
      expect(page.title()).toBe('Johto Pokédex');
      expect(page.count()).toBe('2 / 3');
      expect(page.ids()).toEqual([3, 4, 5]);
      expect(page.chosen()).toBe('pokedex-entry-3');
      expect(list.scrollTop).toBe(0);
      expect(snapshotHtml(page.element).replace(/select-menu-\d+/g, 'menu')).toMatchSnapshot();
    });

    it('moves with the keyboard only among those of the generation', async () => {
      const page = await open([1, 3, 4]);
      await page.choose('2');

      const visited: (string | undefined)[] = [];
      for (const key of ['ArrowUp', 'End', 'ArrowDown', 'Home', 'PageDown']) {
        await page.press(key);
        visited.push(page.chosen());
      }
      expect(visited).toEqual([3, 5, 5, 3, 5].map((id) => `pokedex-entry-${id}`));
    });

    it('keeps the size and the selector when the captures cannot be loaded', async () => {
      const page = await open([]);
      await page.choose('2');
      expect(page.count()).toBe('0 / 3');

      TestBed.inject(CaptureStore).reload();
      TestBed.tick();
      page.http.expectOne(CAPTURES_URL).flush('boom', { status: 500, statusText: 'Error' });
      await page.fixture.whenStable();

      expect(page.element.querySelector('[role="alert"]')?.textContent).toContain('captures');
      expect(page.trigger()).not.toBeNull();
      expect(page.ids()).toEqual([3, 4, 5]);
    });

    it('keeps the generation on coming back from the details, and forgets it anywhere else', async () => {
      const page = await open([1, 3, 4]);
      const router = TestBed.inject(Router);
      router.resetConfig([{ path: '**', children: [] }]);
      await page.choose('2');
      page.rows()[1].click();

      await router.navigateByUrl('/pokedex/4');
      await router.navigateByUrl('/pokedex');
      const back = await reopen(page.fixture);
      expect(back.title()).toBe('Johto Pokédex');
      expect(back.chosen()).toBe('pokedex-entry-4');

      await router.navigateByUrl('/shop');
      expect(TestBed.inject(PokedexPosition)).toMatchObject({
        generation: null,
        selectedId: null,
        scrollTop: 0,
      });
      await router.navigateByUrl('/pokedex');
      const later = on(TestBed.createComponent(PokedexComponent));
      await vi.waitFor(() => expect(later.title()).toBe('National Pokédex'));
      expect(later.chosen()).toBe('pokedex-entry-1');
    });

    it('goes through nine generations and numbers of four digits', async () => {
      const ends = [151, 251, 386, 493, 649, 721, 809, 905, 1025];
      const nine = ends.map((last, index) => ({
        number: index + 1,
        region: 'kanto',
        first: (ends[index - 1] ?? 0) + 1,
        last,
      }));
      const page = await open(
        [1025],
        Array.from({ length: 1025 }, (_, index) => `pokemon${index + 1}`),
        nine,
      );
      expect(page.count()).toBe('1 / 1025');

      page.trigger()!.click();
      await page.fixture.whenStable();
      expect(page.options()).toHaveLength(10);
      const menu = page.options()[0].parentElement!;
      for (const key of ['End', 'Enter']) {
        menu.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        await page.fixture.whenStable();
      }

      expect(page.trigger()!.textContent!.trim()).toBe('Generation 9 · Kanto');
      expect(page.count()).toBe('1 / 120');
      const last = page.element.querySelector<HTMLElement>('[data-species="1025"]')!;
      last.click();
      await page.fixture.whenStable();
      expect(last.querySelector('small')!.textContent).toBe('No. 1025');
      expect(page.heading()).toBe('No. 1025 Pokemon1025');
    });
  });

  describe('sprites', () => {
    let tell: (id: number, isIntersecting: boolean) => void;

    beforeEach(() => {
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          constructor(callback: (entries: unknown[]) => void) {
            tell = (id, isIntersecting) =>
              callback([
                { isIntersecting, target: document.querySelector(`[data-species="${id}"]`) },
              ]);
          }
          observe(): void {}
          disconnect(): void {}
        },
      );
    });
    afterEach(() => vi.unstubAllGlobals());

    it('come as they get near the screen, and stay', async () => {
      const names = Array.from({ length: 300 }, (_, index) => `pokemon${index + 1}`);
      const { fixture, element, load, press } = setup([1]);
      document.body.append(element);
      await load(...names);
      const sprites = () =>
        [...element.querySelectorAll('[data-species]')]
          .filter((row) => row.querySelector('img'))
          .map((row) => Number(row.getAttribute('data-species')));
      expect(sprites()).toHaveLength(60);

      tell(100, false);
      tell(90, true);
      await fixture.whenStable();
      expect(sprites()).toEqual([...Array.from({ length: 60 }, (_, index) => index + 1), 90]);

      // A jump to the end does not wait for the list
      await press('End');
      expect(sprites()).toContain(300);
      expect(sprites()).not.toContain(150);

      fixture.destroy();
      const again = TestBed.createComponent(PokedexComponent);
      await again.whenStable();
      expect(
        (again.nativeElement as HTMLElement).querySelector('[data-species="90"] img'),
      ).not.toBeNull();
    });
  });
});
