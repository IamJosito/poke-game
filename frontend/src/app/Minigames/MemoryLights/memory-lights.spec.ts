import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CAPTURES_URL } from '../../services/capture.service';
import { POKEMON_URL, SPECIES_URL } from '../../services/pokemon-detail.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { SoundService } from '../../sound/sound.service';
import { snapshotHtml } from '../../testing/html';
import { settle } from '../../testing/inventory';
import { pokemonListResponse } from '../../testing/pokemon';
import { flushPokemonDetail } from '../../testing/pokemon-detail';
import { storeSession } from '../../testing/session';
import { CONFETTI } from '../CircleCatch/capture-animator';
import { NO_MOTION } from '../../shared/reduced-motion';
import { WildEncounter } from '../wild-encounter';
import { MemoryLightsComponent, PRESS_MS } from './memory-lights';
import { MEMORY_LEVELS } from './memory-rules';
import { capturesOf } from '../../testing/captures';

describe('MemoryLightsComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  const { length, litMs, gapMs } = MEMORY_LEVELS.common;
  /** Long enough to show the whole pattern of a common Pokémon */
  const SHOWING = length * (litMs + gapMs);

  /** Only the timeouts of the game: the rest of the clock keeps going, so Angular does too */
  const fakeTimers = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

  async function setup({ reducedMotion = false, captured = [] as number[] } = {}) {
    storeSession();
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const confetti = { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        WildEncounter,
        { provide: CONFETTI, useValue: confetti },
        { provide: NO_MOTION, useValue: () => reducedMotion },
      ],
    });
    const fixture = TestBed.createComponent(MemoryLightsComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf(captured));
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends Element = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const click = (selector: string) => {
      find<HTMLButtonElement>(selector)!.click();
      TestBed.tick();
    };
    const encounter = TestBed.inject(WildEncounter);
    /** Looks for a wild Pokémon, or presses a button that does, and answers the requests */
    const meet = async (selector?: string, id = 1) => {
      if (selector) {
        click(selector);
      } else {
        encounter.search();
        TestBed.tick();
      }
      flushPokemonDetail(http, id);
      await fixture.whenStable();
    };
    const wait = (milliseconds: number) => {
      vi.advanceTimersByTime(milliseconds);
      TestBed.tick();
    };
    /**
     * Back to real time, once nothing is left waiting for the fake one: Angular may have a repaint
     * scheduled on it, which would never happen and leave the fixture unstable for good
     */
    const resume = async () => {
      vi.runAllTimers();
      vi.useRealTimers();
      // What was waiting for an answer goes on, and is painted
      await settle();
      TestBed.tick();
      await fixture.whenStable();
    };
    /** Shows a pattern with the given lights, up to the turn of the player */
    const watch = (lights = [0, 2, 4]) => {
      lights.forEach((light) => random.mockReturnValueOnce(light / 5));
      click('[data-show]');
      wait(SHOWING);
    };
    const press = (...lights: number[]) =>
      lights.forEach((light) => click(`[data-light="${light}"]`));
    const key = (value: string, init: KeyboardEventInit = {}, target: EventTarget = document) => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true, ...init }));
      TestBed.tick();
    };
    const message = () => find('[data-message]')!.textContent!.trim();
    const lit = () => find('[data-lit]')?.getAttribute('data-light') ?? null;
    const disabled = () => find<HTMLButtonElement>('[data-light="0"]')!.disabled;
    const marks = () => element.querySelectorAll('[data-mark].bg-dex-ink').length;
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const sounds = () => play.mock.calls.flat().filter((effect) => effect !== 'select');

    return {
      ...{
        fixture,
        element,
        http,
        confetti,
        encounter,
        find,
        click,
        meet,
        wait,
        resume,
        watch,
        press,
        key,
      },
      ...{ message, lit, disabled, marks, sounds },
    };
  }

  it('plays its own tune while it is open', async () => {
    const release = vi.fn();
    const hold = vi.spyOn(SoundService.prototype, 'holdMusic').mockReturnValue(release);
    await setup();
    expect(hold).toHaveBeenCalledWith('lights');

    TestBed.resetTestingModule();
    expect(release).toHaveBeenCalled();
    hold.mockRestore();
  });

  it('shows the pattern and catches the Pokémon once it is repeated', async () => {
    const game = await setup();
    expect(snapshotHtml(game.element)).toMatchSnapshot();
    await game.meet();

    expect(game.message()).toBe('A wild ??? appeared!');
    expect(game.element.querySelectorAll('[data-light]')).toHaveLength(5);
    expect(game.element.querySelectorAll('[data-mark]')).toHaveLength(length);
    expect(game.find('[data-rarity]')!.textContent!.trim()).toBe('Common');
    expect(game.disabled()).toBe(true);
    expect(snapshotHtml(game.element)).toMatchSnapshot();

    fakeTimers();
    [0, 2, 4].forEach((light) => vi.mocked(Math.random).mockReturnValueOnce(light / 5));
    game.click('[data-show]');
    expect(game.message()).toBe('Watch the pattern...');
    expect(game.find('[data-another]')).toBeNull();
    for (const light of ['0', '2', '4']) {
      game.wait(gapMs);
      expect(game.lit()).toBe(light);
      expect(game.disabled()).toBe(true);
      game.wait(litMs);
      expect(game.lit()).toBeNull();
    }

    expect(game.message()).toBe('Your turn! Repeat the pattern.');
    game.press(0);
    expect(game.lit()).toBe('0');
    expect(game.marks()).toBe(1);
    game.wait(PRESS_MS);
    expect(game.lit()).toBeNull();
    game.press(2, 4);

    expect(game.confetti.fire).toHaveBeenCalledTimes(1);
    expect(game.message()).toBe('Saving the capture...');
    game.http
      .expectOne({ method: 'PUT', url: `${CAPTURES_URL}/1` })
      .flush({ pokemonId: 1, quantity: 1 });
    await game.resume();

    expect(game.message()).toBe('Gotcha! Bulbasaur was caught!');
    expect(game.sounds()).toEqual([
      ...['appear', 'light1', 'light3', 'light5'],
      ...['light1', 'light3', 'light5', 'caught'],
    ]);
    expect(snapshotHtml(game.element)).toMatchSnapshot();

    await game.meet('[data-another]', 2);
    expect(game.message()).toBe('A wild ??? appeared!');
  });

  it('gives three attempts before the Pokémon runs away', async () => {
    const game = await setup();
    await game.meet();
    fakeTimers();

    game.watch();
    game.press(0, 1);

    expect(game.message()).toBe('Wrong light! Try a new pattern.');
    expect(game.find('[data-attempts]')!.textContent!.trim()).toBe('Attempts: 2');
    expect(game.find('[data-show]')!.textContent!.trim()).toBe('Show a new pattern');
    expect(game.marks()).toBe(0);
    expect(game.lit()).toBeNull();
    expect(snapshotHtml(game.element)).toMatchSnapshot();

    game.watch();
    game.press(1);
    game.watch();
    game.press(1);

    expect(game.message()).toBe('The wild Pokémon fled.');
    expect(game.find('app-pokemon-artwork')).toBeNull();
    expect(game.find('[data-show]')).toBeNull();
    expect(game.sounds().at(-1)).toBe('fled');
    game.http.expectNone({ method: 'PUT', url: `${CAPTURES_URL}/1` });

    vi.useRealTimers();
    await game.meet('[data-another]', 2);
    expect(game.find('[data-attempts]')!.textContent!.trim()).toBe('Attempts: 3');
  });

  it('can be played with the number keys, only during the turn of the player', async () => {
    const game = await setup({ reducedMotion: true });
    await game.meet();
    fakeTimers();

    game.key('1');
    game.watch([0, 0, 1]);
    game.key('x');
    game.key('1', { ctrlKey: true });
    game.key('1', { repeat: true });
    const input = document.body.appendChild(document.createElement('input'));
    game.key('1', {}, input);
    input.remove();
    expect(game.marks()).toBe(0);

    game.key('1');
    game.key('1');
    game.key('2');

    expect(game.confetti.fire).not.toHaveBeenCalled();
    game.http
      .expectOne({ method: 'PUT', url: `${CAPTURES_URL}/1` })
      .flush({ pokemonId: 1, quantity: 1 });
  });

  it('lets a capture the API refused be saved again', async () => {
    const game = await setup();
    await game.meet();
    fakeTimers();
    game.watch();
    game.press(0, 2, 4);
    game.http
      .expectOne({ method: 'PUT', url: `${CAPTURES_URL}/1` })
      .flush('boom', { status: 500, statusText: 'Error' });
    await game.resume();

    expect(game.message()).toBe('Got it! The capture still has to be saved.');
    game.click('.game-button');
    game.http
      .expectOne({ method: 'PUT', url: `${CAPTURES_URL}/1` })
      .flush({ pokemonId: 1, quantity: 1 });
  });

  it('retries a Pokémon whose details could not be loaded', async () => {
    const game = await setup();
    await game.meet();
    const fail = async (selector: string) => {
      game.click(selector);
      game.http.expectOne(`${POKEMON_URL}/2`).flush('boom', { status: 500, statusText: 'Error' });
      game.http.match(`${SPECIES_URL}/2`);
      await game.fixture.whenStable();
    };

    await fail('[data-another]');
    expect(game.element.textContent).toContain('Could not load');
    await game.meet('[data-retry]', 2);
    expect(game.message()).toBe('A wild ??? appeared!');
  });

  it('stops the pattern when the game is closed', async () => {
    const game = await setup();
    await game.meet();
    fakeTimers();
    game.click('[data-show]');

    game.fixture.destroy();

    // Nothing is left to happen: a minute later, not one more sound
    const heard = game.sounds().length;
    game.wait(60_000);
    expect(game.sounds()).toHaveLength(heard);
  });

  it('shows the Pokémon as a silhouette only while it is new to the trainer', async () => {
    const image = (game: Awaited<ReturnType<typeof setup>>) =>
      game.find<HTMLImageElement>('app-pokemon-artwork img')!;
    const fresh = await setup();
    await fresh.meet();
    expect(image(fresh).classList.contains('brightness-0')).toBe(true);
    expect(fresh.find('app-pokemon-artwork span')!.textContent!.trim()).toBe('?');
    expect(fresh.message()).toBe('A wild ??? appeared!');
    fresh.fixture.destroy();
    TestBed.resetTestingModule();

    const owner = await setup({ captured: [1] });
    await owner.meet();
    expect(image(owner).classList.contains('brightness-0')).toBe(false);
    expect(owner.find('app-pokemon-artwork span')).toBeNull();
    expect(owner.message()).toBe('A wild Bulbasaur appeared!');
  });
});
