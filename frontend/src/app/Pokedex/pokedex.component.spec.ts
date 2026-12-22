import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { loadCatalog } from '../catalog/pokedex-catalog';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL } from '../services/capture.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { SoundService } from '../sound/sound.service';
import { CaptureStore } from '../store/capture.store';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { storeSession } from '../testing/session';
import { logOutFromSidebar } from '../testing/sidebar';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { PokedexComponent } from './pokedex.component';
import { capturesOf } from '../testing/captures';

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
      http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse(...names));
      // The types of the preview come with the catalog, which is loaded on demand
      await loadCatalog();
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

    http.expectOne(FIRST_GENERATION_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not load');

    element.querySelector<HTMLButtonElement>('[data-retry]')!.click();
    TestBed.tick();
    http.expectOne(FIRST_GENERATION_URL);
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
});
