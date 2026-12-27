import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CAPTURES_URL } from '../../services/capture.service';
import { POKEMON_URL, SPECIES_URL } from '../../services/pokemon-detail.service';
import { POKEMON_LIST_URL } from '../../services/pokemon.service';
import { SoundService } from '../../sound/sound.service';
import { settle } from '../../testing/inventory';
import { pokemonListResponse } from '../../testing/pokemon';
import { flushPokemonDetail } from '../../testing/pokemon-detail';
import { storeSession } from '../../testing/session';
import { CONFETTI } from '../../shared/Feedback/effects-tokens';
import { NO_MOTION } from '../../shared/reduced-motion';
import { WildEncounter } from '../wild-encounter';
import { MemoryLightsComponent, MISTAKE_MS } from './memory-lights';
import { MEMORY_LEVELS, patternTiming } from './memory-rules';
import { capturesOf, flushEncounter } from '../../testing/captures';
import { fakeImages } from '../../testing/image';

describe('MemoryLightsComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  /** Long enough to show the whole pattern of a common Pokémon */
  const SHOWING = patternTiming(MEMORY_LEVELS.common).reduce(
    (total, { gapMs, litMs }) => total + gapMs + litMs,
    0,
  );

  /** Only the timeouts of the game: the rest of the clock keeps going, so Angular does too */
  const fakeTimers = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

  async function setup({ reducedMotion = false, captured = [] as number[] } = {}) {
    storeSession();
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const confetti = { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ cached: true }).provider,
        WildEncounter,
        { provide: CONFETTI, useValue: confetti },
        { provide: NO_MOTION, useValue: () => reducedMotion },
      ],
    });
    const fixture = TestBed.createComponent(MemoryLightsComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf(captured));
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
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
      if (selector !== '[data-retry]') {
        await flushEncounter(http, { pokemonId: id });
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

  it('retries a Pokémon whose details could not be loaded', async () => {
    const game = await setup();
    await game.meet();
    const fail = async () => {
      game.encounter.search();
      TestBed.tick();
      await flushEncounter(game.http, { pokemonId: 2 });
      game.http.expectOne(`${POKEMON_URL}/2`).flush('boom', { status: 500, statusText: 'Error' });
      game.http.match(`${SPECIES_URL}/2`);
      await game.fixture.whenStable();
    };

    await fail();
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

  const floats = (element: HTMLElement) =>
    [...element.querySelectorAll('.dp-float')].map((words) => words.textContent);
  const fullHearts = (element: HTMLElement) =>
    element.querySelectorAll('[data-heart="full"]').length;

  it('counts the lights in a row, with sparks of their colour', async () => {
    const game = await setup();
    await game.meet();
    fakeTimers();
    game.watch();

    game.press(0);
    expect(floats(game.element)).toEqual([]);
    game.press(2, 4);

    expect(floats(game.element)).toEqual(['×2', '×3']);
    expect(game.element.querySelector('.dp-float--gold')!.textContent).toBe('×3');
    expect(
      game.confetti.fire.mock.calls.slice(0, 3).map(([options]) => options.particleCount),
    ).toEqual([21, 24, 27]);
    await game.resume();
  });

  it('says it was close when one light was left, and takes a heart', async () => {
    const game = await setup();
    await game.meet();
    fakeTimers();
    game.watch();
    expect(fullHearts(game.element)).toBe(3);

    game.press(0, 2, 1);

    expect(game.message()).toBe('So close! You were 1 light short.');
    expect(floats(game.element)).toContain('So close!');
    expect(game.sounds()).toContain('casi');
    expect(fullHearts(game.element)).toBe(2);
    const red = game.find<HTMLButtonElement>('[data-light="1"]')!;
    expect(red.style.opacity).toBe('1');
    game.wait(MISTAKE_MS);
    expect(red.style.opacity).toBe('0.5');

    // Far from the end, only that it was wrong
    game.watch();
    game.press(1);
    expect(game.message()).toBe('Wrong light! Try a new pattern.');
    await game.resume();
  });
});
