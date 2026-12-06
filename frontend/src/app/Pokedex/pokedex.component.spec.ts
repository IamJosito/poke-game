import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AUTH_URL } from '../services/auth.service';
import { CAPTURES_URL } from '../services/capture.service';
import { FIRST_GENERATION_URL } from '../services/pokemon.service';
import { SoundService } from '../sound/sound.service';
import { CaptureStore } from '../store/capture.store';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { flushPokemonDetail } from '../testing/pokemon-detail';
import { storeSession } from '../testing/session';
import { logOutFromTrainerMenu } from '../testing/trainer-menu';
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
      await fixture.whenStable();
    };
    const click = async (label: string) => {
      button(label)!.click();
      await fixture.whenStable();
    };

    const heading = () => element.querySelector('h2')?.textContent?.replace(/\s+/g, ' ').trim();
    const rows = () => [...element.querySelectorAll<HTMLElement>('[role="option"]')];
    const press = async (key: string) => {
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      element.querySelector('[role="listbox"]')!.dispatchEvent(event);
      await fixture.whenStable();
      return event;
    };

    return { fixture, element, http, button, load, click, heading, rows, press };
  }

  it('lists every pokemon and shows the first one', async () => {
    const { element, heading, rows, load } = setup([1]);
    expect(element.querySelector('[role="status"]')).not.toBeNull();

    await load('bulbasaur', 'ivysaur');

    expect(rows()).toHaveLength(2);
    expect(heading()).toBe('No. 001 Bulbasaur');
    expect(element.querySelector('[data-testid="caught-count"]')?.textContent).toBe('1');
    expect(element.querySelector('[data-testid="total-count"]')?.textContent).toBe('2');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows how many copies of a pokemon the trainer has, and releases them one by one', async () => {
    const { fixture, element, http, load } = setup([1]);
    await load('bulbasaur', 'ivysaur');
    expect(element.querySelector('[data-copies]')).toBeNull();

    const capture = TestBed.inject(CaptureStore).capture(1);
    http.expectOne(`${CAPTURES_URL}/1`).flush({ pokemonId: 1, quantity: 3 });
    await capture;
    await fixture.whenStable();
    expect(element.querySelectorAll('[data-copies]').length).toBe(2);
    expect(element.querySelector('[data-copies]')!.textContent).toContain('×3');
    expect(snapshotHtml(element)).toMatchSnapshot();

    const release = TestBed.inject(CaptureStore).release(1);
    http.expectOne(`${CAPTURES_URL}/1`).flush({ pokemonId: 1, quantity: 2 });
    await release;
    await fixture.whenStable();
    expect(element.querySelector('[data-copies]')!.textContent).toContain('×2');
  });

  it('selects a pokemon with a click and hides the undiscovered ones', async () => {
    const { fixture, element, heading, rows, load } = setup([1]);
    await load('bulbasaur', 'ivysaur');

    rows()[1].click();
    await fixture.whenStable();

    expect(heading()).toBe('No. 002 ???');
    expect(rows().map((row) => row.getAttribute('aria-selected'))).toEqual(['false', 'true']);
    expect(element.querySelector('section a')?.getAttribute('href')).toBe('/minigames');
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
    expect(play.mock.calls).toEqual(Array(6).fill(['cursor']));
    expect((await press('a')).defaultPrevented).toBe(false);
  });

  it('opens the details of a caught pokemon and closes them', async () => {
    const { fixture, element, http, button, load, rows, press } = setup([1]);
    await load('bulbasaur', 'ivysaur');
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const modal = () => element.querySelector('app-pokemon-detail');
    const close = async () => {
      element.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click();
      await fixture.whenStable();
    };

    // Stable only once the requests are answered, hence no `click` helper here
    button('View details')!.click();
    TestBed.tick();
    flushPokemonDetail(http, 1);
    await fixture.whenStable();
    expect(modal()?.querySelector('h2')?.textContent).toContain('Bulbasaur');
    await close();
    expect(modal()).toBeNull();

    await press('Enter');
    expect(modal()).not.toBeNull();
    await close();

    rows()[0].dispatchEvent(new MouseEvent('dblclick'));
    await fixture.whenStable();
    expect(modal()).not.toBeNull();
    await close();

    expect(play.mock.calls.flat()).toEqual(['open', 'close', 'open', 'close', 'open', 'close']);

    // An undiscovered Pokémon keeps its secrets
    await press('ArrowDown');
    await press('Enter');
    expect(button('View details')).toBeUndefined();
    expect(modal()).toBeNull();
  });

  it('releases a caught pokemon only after its captcha is solved', async () => {
    const { fixture, element, http, button, load, click } = setup([1]);
    await load('bulbasaur', 'ivysaur');
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const dialog = () => element.querySelector('dialog');
    const pickBulbasaur = async () => {
      element
        .querySelectorAll<HTMLImageElement>('dialog img[alt="Bulbasaur"]')
        .forEach((image) => image.closest('button')!.click());
      await fixture.whenStable();
    };

    await click('Release');
    await click('Cancel');
    expect(dialog()).toBeNull();

    await click('Release');
    await pickBulbasaur();
    await click('Release Bulbasaur');

    expect(dialog()).toBeNull();
    expect(button('Releasing...')?.disabled).toBe(true);
    http.expectOne(`${CAPTURES_URL}/1`).flush('boom', { status: 500, statusText: 'Error' });
    await vi.waitFor(() =>
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not release'),
    );

    await click('Release');
    await pickBulbasaur();
    await click('Release Bulbasaur');
    http.expectOne(`${CAPTURES_URL}/1`).flush({ pokemonId: 1, quantity: 0 });
    await vi.waitFor(() => expect(element.querySelector('h2')?.textContent).toContain('???'));
    // Every time the captcha is solved
    expect(play.mock.calls.flat().filter((effect) => effect === 'release')).toHaveLength(2);
  });

  it('lets the user retry when the pokemon cannot be loaded', async () => {
    const { fixture, element, http, click } = setup();

    http.expectOne(FIRST_GENERATION_URL).flush('boom', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not load');

    element.querySelector<HTMLButtonElement>('p-button button')!.click();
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
    logOutFromTrainerMenu(element);
    http.expectOne(`${AUTH_URL}/logout`).flush(null, { status: 204, statusText: 'No Content' });
  });
});
