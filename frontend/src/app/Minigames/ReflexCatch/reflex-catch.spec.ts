import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CAPTURES_URL } from '../../services/capture.service';
import { POKEMON_URL, SPECIES_URL } from '../../services/pokemon-detail.service';
import { POKEMON_LIST_URL } from '../../services/pokemon.service';
import { SoundService } from '../../sound/sound.service';
import { fakeImages } from '../../testing/image';
import { pokemonListResponse } from '../../testing/pokemon';
import { flushPokemonDetail } from '../../testing/pokemon-detail';
import { storeSession } from '../../testing/session';
import { CONFETTI } from '../../shared/Feedback/effects-tokens';
import { NO_MOTION } from '../../shared/reduced-motion';
import { WildEncounter } from '../wild-encounter';
import { ReflexCatchComponent } from './reflex-catch';
import { REFLEX_LEVELS, waitMs, DECOY_SHARE } from './reflex-rules';
import { capturesOf, flushEncounter } from '../../testing/captures';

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

  async function setup({
    reducedMotion = false,
    captured = [] as number[],
    automatic = true,
  } = {}) {
    storeSession();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { images, provider } = fakeImages({ cached: automatic });
    const confetti = { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        WildEncounter,
        provider,
        { provide: CONFETTI, useValue: confetti },
        { provide: NO_MOTION, useValue: () => reducedMotion },
      ],
    });
    const fixture = TestBed.createComponent(ReflexCatchComponent);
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
      // The artworks arrive a few promises later, even with the timers of the game faked
      for (let turn = 0; turn < 10; turn++) {
        await Promise.resolve();
      }
      TestBed.tick();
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
    const marks = () =>
      [...element.querySelectorAll<HTMLElement>('[data-mark]')].filter(
        (mark) => mark.style.background !== 'transparent',
      ).length;
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const sounds = () => play.mock.calls.flat().filter((effect) => effect !== 'select');

    return {
      ...{ images, fixture, element, http, confetti, encounter, find, click, meet, wait, resume },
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

  it('waits for the artworks to start, as the Pokémon is only in sight for a moment', async () => {
    const game = await setup({ automatic: false });
    await game.meet();
    const button = () => game.find<HTMLButtonElement>('[data-start]')!;
    const names = () => game.images.map(({ src }) => src.split('/').at(-1));

    // The Pokémon does not appear without its own
    expect(names()).toEqual(['1.png']);
    expect(game.encounter.wild()).toBeNull();

    game.images[0].load();
    await vi.waitFor(() => {
      TestBed.tick();
      expect(names()).toEqual(['1.png', '100.png']);
    });
    await game.fixture.whenStable();
    expect(button().disabled).toBe(true);
    expect(game.message()).toBe('Loading details...');

    game.images[1].load();
    await vi.waitFor(() => {
      TestBed.tick();
      expect(button().disabled).toBe(false);
    });
    expect(game.message()).toContain('Bulbasaur');
  });

  it('retries failed requests', async () => {
    const game = await setup();
    await game.meet();

    game.encounter.search();
    TestBed.tick();
    await flushEncounter(game.http, { pokemonId: 2 });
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

  const floats = (element: HTMLElement) =>
    [...element.querySelectorAll('.dp-float')].map((words) => words.textContent);
  const fullHearts = (element: HTMLElement) =>
    element.querySelectorAll('[data-heart="full"]').length;
  type Game = Awaited<ReturnType<typeof setup>>;
  const decoy = (game: Game) => game.find<HTMLButtonElement>('[data-decoy]')!;
  const decoyInSight = (game: Game) => !decoy(game).classList.contains('invisible');
  const tapDecoy = (game: Game) => {
    decoy(game).dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    TestBed.tick();
  };

  it('tells how quick each tap was, and keeps the combo', async () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const game = await setup();
    await game.meet();
    game.start();
    expect(game.element.querySelector('[data-hint]')!.textContent).toContain('tap Voltorb');

    game.wait(WAIT);
    now.mockReturnValue(1312);
    game.pointer();
    expect(floats(game.element)).toEqual(['Lightning! 312 ms']);
    expect(game.sounds()).toContain('rayo');
    expect(game.find('[data-squash]')).not.toBeNull();
    expect(game.find('[data-combo]')).toBeNull();

    now.mockReturnValue(2000);
    game.wait(WAIT);
    now.mockReturnValue(2400);
    game.pointer();
    expect(floats(game.element)).toEqual(['Fast!']);
    expect(game.find('[data-combo]')!.textContent!.trim()).toBe('Combo ×2');
    game.resume();
  });

  it('takes a heart and the combo from whoever taps the decoy', async () => {
    const game = await setup();
    await game.meet();
    game.start();
    game.catchIt();
    game.wait(WAIT);
    // The second time it comes with the decoy, far from it
    expect(game.inSight()).toBe(true);
    expect(decoyInSight(game)).toBe(true);
    expect(decoy(game).style.left).not.toBe(game.find('[data-spot]')!.style.left);

    tapDecoy(game);

    expect(game.message()).toBe('Careful! Voltorb was a decoy.');
    expect(floats(game.element)).toEqual(['It was a decoy!']);
    expect(game.sounds()).toContain('decoy');
    expect(fullHearts(game.element)).toBe(2);
    expect(game.find('[data-combo]')).toBeNull();
    expect(game.inSight()).toBe(false);
    expect(decoyInSight(game)).toBe(false);
    game.resume();
  });

  it('praises whoever leaves a lone decoy alone, and tells a near miss', async () => {
    const game = await setup();
    await game.meet();
    vi.mocked(Math.random).mockReturnValueOnce(0.9).mockReturnValueOnce(0.9);
    game.start();
    game.catchIt(2);
    game.wait(WAIT);
    expect(decoyInSight(game)).toBe(true);
    expect(game.inSight()).toBe(false);

    game.wait(visibleMs * DECOY_SHARE);
    expect(game.message()).toBe('Well spotted!');

    game.wait(WAIT + visibleMs);
    expect(game.message()).toBe('So close! You were one tap short.');
    expect(fullHearts(game.element)).toBe(2);
    game.resume();
  });

  it('counts a key pressed on a lone decoy, and lets the Pokémon flee with the last heart', async () => {
    const game = await setup();
    await game.meet();
    vi.mocked(Math.random).mockReturnValueOnce(0.9).mockReturnValueOnce(0.9);
    game.start();
    game.wait(WAIT + visibleMs);
    expect(game.message()).toBe('Too slow! It hid.');

    game.catchIt(1);
    game.wait(WAIT);
    game.key('Enter');
    expect(fullHearts(game.element)).toBe(1);

    game.wait(WAIT);
    decoy(game).click();
    game.wait(visibleMs);
    expect(game.message()).toBe('The wild Pokémon fled.');
    game.resume();
  });
});
