import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CAPTURES_URL } from '../../services/capture.service';
import { POKEMON_URL, SPECIES_URL } from '../../services/pokemon-detail.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { SoundService } from '../../sound/sound.service';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import { flushPokemonDetail } from '../../testing/pokemon-detail';
import { storeSession } from '../../testing/session';
import { CONFETTI } from '../CircleCatch/capture-animator';
import { NO_MOTION } from '../../shared/reduced-motion';
import { GameActivity } from '../game-activity';
import { WildEncounter } from '../wild-encounter';
import { ReflexCatchComponent } from './reflex-catch';
import { REFLEX_LEVELS, waitMs } from './reflex-rules';
import { capturesOf } from '../../testing/captures';

describe('ReflexCatchComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  const { visibleMs, appearances, size } = REFLEX_LEVELS.common;
  /** With every draw at zero the Pokémon waits the least */
  const WAIT = waitMs(() => 0);

  /** Only the timeouts of the game: the rest of the clock keeps going, so Angular does too */
  const fakeTimers = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

  async function setup({ reducedMotion = false, captured = [] as number[] } = {}) {
    storeSession();
    vi.spyOn(Math, 'random').mockReturnValue(0);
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
    const fixture = TestBed.createComponent(ReflexCatchComponent);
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
    /** Back to real time, once nothing is left waiting for the fake one */
    const resume = () => {
      vi.runOnlyPendingTimers();
      vi.useRealTimers();
    };
    const start = () => {
      fakeTimers();
      click('[data-start]');
    };
    const target = () => find<HTMLButtonElement>('[data-target]');
    const inSight = () => !!target() && !target()!.classList.contains('invisible');
    const pointer = (button = 0) => {
      const event = new MouseEvent('pointerdown', { button, bubbles: true, cancelable: true });
      target()!.dispatchEvent(event);
      TestBed.tick();
    };
    /** Waits for the Pokémon to show up and taps it */
    const catchIt = (times = 1) => {
      for (let time = 0; time < times; time++) {
        wait(WAIT);
        pointer();
      }
    };
    const key = (value: string, init: KeyboardEventInit = {}, on: EventTarget = document) => {
      const event = new KeyboardEvent('keydown', {
        key: value,
        bubbles: true,
        cancelable: true,
        ...init,
      });
      on.dispatchEvent(event);
      TestBed.tick();
      return event;
    };
    const message = () => find('[data-message]')!.textContent!.trim();
    /** The capture is saved a few promises after the answer of the API */
    const says = (expected: string) => vi.waitFor(() => expect(message()).toBe(expected));
    const attempts = () => find('[data-attempts]')!.textContent!.trim();
    const marks = () => element.querySelectorAll('[data-mark].bg-dex-ink').length;
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const sounds = () => play.mock.calls.flat().filter((effect) => effect !== 'select');

    return {
      ...{ fixture, element, http, confetti, encounter, find, click, meet, wait, resume },
      ...{ start, target, inSight, pointer, catchIt, key, message, says, attempts, marks, sounds },
    };
  }

  it('plays its own tune while it is open', async () => {
    const release = vi.fn();
    const hold = vi.spyOn(SoundService.prototype, 'holdMusic').mockReturnValue(release);
    await setup();
    expect(hold).toHaveBeenCalledWith('whack');

    TestBed.resetTestingModule();
    expect(release).toHaveBeenCalled();
    hold.mockRestore();
  });

  it('shows the Pokémon and catches it once it is tapped enough times', async () => {
    const game = await setup();
    expect(snapshotHtml(game.element)).toMatchSnapshot();
    await game.meet();

    expect(game.message()).toBe('A wild Bulbasaur appeared!');
    // New to the trainer: a silhouette until it is caught
    expect(game.find('img')!.getAttribute('alt')).toBe('Unknown Pokémon');
    expect(game.find('app-pokemon-artwork span')!.textContent!.trim()).toBe('?');
    expect(game.element.querySelectorAll('[data-mark]')).toHaveLength(appearances);
    expect(game.find('[data-rarity]')!.textContent!.trim()).toBe('Common');
    expect(snapshotHtml(game.element)).toMatchSnapshot();

    game.start();
    expect(game.message()).toBe('Get ready...');
    expect(game.target()).toBeNull();
    expect(game.find('[data-another]')).toBeNull();

    game.wait(WAIT);
    expect(game.inSight()).toBe(true);
    expect(game.message()).toBe('Now! Tap it!');
    expect(game.find('[data-spot]')!.style.width).toBe(`${size}px`);
    expect(snapshotHtml(game.element)).toMatchSnapshot();

    game.pointer();
    expect(game.inSight()).toBe(false);
    expect(game.marks()).toBe(1);
    expect(game.find('[data-burst]')).not.toBeNull();
    expect(game.message()).toBe('Got it! Here it comes again...');

    game.catchIt(appearances - 1);

    expect(game.confetti.fire).toHaveBeenCalledTimes(1);
    expect(game.message()).toBe('Saving the capture...');
    game.resume();
    game.http
      .expectOne({ method: 'PUT', url: `${CAPTURES_URL}/1` })
      .flush({ pokemonId: 1, quantity: 1 });
    await game.says('Gotcha! Bulbasaur was caught!');
    expect(game.find('img')!.getAttribute('alt')).toBe('Bulbasaur');
    expect(game.sounds()).toEqual(['appear', 'cursor', 'hit', 'cursor', 'hit', 'cursor', 'caught']);
    expect(snapshotHtml(game.element)).toMatchSnapshot();

    await game.meet('[data-another]', 2);
    expect(game.message()).toBe('A wild Ivysaur appeared!');
    expect(game.marks()).toBe(0);
  });

  it('lets the Pokémon get away twice before it flees', async () => {
    const game = await setup();
    const activity = TestBed.inject(GameActivity);
    expect(activity.playing()).toBe(false);
    await game.meet();
    TestBed.tick();
    // Nothing pops up over the round, until it ends
    expect(activity.playing()).toBe(true);
    game.start();

    game.wait(WAIT);
    game.wait(visibleMs);

    expect(game.inSight()).toBe(false);
    expect(game.attempts()).toBe('Attempts: 2');
    expect(game.message()).toBe('Too slow! It got away.');
    expect(game.find('[data-burst]')).toBeNull();
    // Tapping where it was does nothing
    game.pointer();
    expect(game.marks()).toBe(0);

    for (let time = 0; time < 2; time++) {
      game.wait(WAIT);
      game.wait(visibleMs);
    }

    expect(game.message()).toBe('The wild Pokémon fled.');
    TestBed.tick();
    expect(activity.playing()).toBe(false);
    expect(game.find('app-pokemon-artwork')).toBeNull();
    expect(game.find('[data-start]')).toBeNull();
    expect(game.sounds().at(-1)).toBe('fled');
    // Nothing is left to happen: a minute later, not one more sound
    const heard = game.sounds().length;
    game.wait(60_000);
    expect(game.sounds()).toHaveLength(heard);
    game.http.expectNone({ method: 'PUT', url: `${CAPTURES_URL}/1` });
    expect(snapshotHtml(game.element)).toMatchSnapshot();

    vi.useRealTimers();
    await game.meet('[data-another]', 2);
    expect(game.attempts()).toBe('Attempts: 3');
    TestBed.tick();
    expect(activity.playing()).toBe(true);
    void game.encounter.capture(2);
    TestBed.tick();
    expect(activity.playing()).toBe(false);
    game.encounter.stop();
    TestBed.tick();
    expect(activity.playing()).toBe(false);
  });

  it('counts a tap once, from the main button or from a screen reader', async () => {
    const game = await setup({ reducedMotion: true });
    await game.meet();
    game.start();
    game.wait(WAIT);

    game.pointer(2);
    game.target()!.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }));
    TestBed.tick();
    expect(game.marks()).toBe(0);

    game.click('[data-target]');
    expect(game.marks()).toBe(1);

    game.catchIt(appearances - 1);
    expect(game.confetti.fire).not.toHaveBeenCalled();
    game.http
      .expectOne({ method: 'PUT', url: `${CAPTURES_URL}/1` })
      .flush({ pokemonId: 1, quantity: 1 });
  });

  it('can be played with Space or Enter, which cannot be pressed ahead of time', async () => {
    const game = await setup();
    await game.meet();
    expect(game.key('Enter').defaultPrevented).toBe(false);
    game.start();

    game.wait(WAIT - 1);
    expect(game.key('Enter').defaultPrevented).toBe(true);
    expect(game.message()).toBe('Too soon! Wait until you see it.');
    game.wait(1);
    expect(game.inSight()).toBe(false);
    game.wait(WAIT - 1);
    expect(game.inSight()).toBe(true);

    game.key('Enter', { repeat: true });
    const link = document.body.appendChild(document.createElement('a'));
    expect(game.key('Enter', {}, link).defaultPrevented).toBe(false);
    link.remove();
    expect(game.marks()).toBe(0);

    game.key(' ', {}, game.target()!);
    expect(game.marks()).toBe(1);
    game.wait(WAIT);
    game.key('Enter');
    expect(game.marks()).toBe(2);
  });

  it('lets a capture the API refused be saved again', async () => {
    const game = await setup();
    await game.meet();
    game.start();
    game.catchIt(appearances);
    game.http
      .expectOne({ method: 'PUT', url: `${CAPTURES_URL}/1` })
      .flush('boom', { status: 500, statusText: 'Error' });
    game.resume();
    await game.says('Got it! The capture still has to be saved.');
    game.click('.game-button');
    game.http
      .expectOne({ method: 'PUT', url: `${CAPTURES_URL}/1` })
      .flush({ pokemonId: 1, quantity: 1 });
  });

  it('retries failed requests', async () => {
    const game = await setup();
    await game.meet();

    game.click('[data-another]');
    game.http.expectOne(`${POKEMON_URL}/2`).flush('boom', { status: 500, statusText: 'Error' });
    game.http.match(`${SPECIES_URL}/2`);
    await game.fixture.whenStable();
    expect(game.element.textContent).toContain('Could not load');
    await game.meet('[data-retry]', 2);
    expect(game.message()).toBe('A wild Ivysaur appeared!');
  });

  it('stops hiding when the game is closed', async () => {
    const game = await setup();
    await game.meet();
    game.start();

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
    fresh.fixture.destroy();
    TestBed.resetTestingModule();

    const owner = await setup({ captured: [1] });
    await owner.meet();
    expect(image(owner).classList.contains('brightness-0')).toBe(false);
    expect(owner.find('app-pokemon-artwork span')).toBeNull();
  });
});
