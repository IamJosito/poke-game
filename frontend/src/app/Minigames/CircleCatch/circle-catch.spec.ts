import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CAPTURES_URL } from '../../services/capture.service';
import { POKEMON_URL, SPECIES_URL } from '../../services/pokemon-detail.service';
import { POKEMON_LIST_URL } from '../../services/pokemon.service';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import {
  ABILITY_URLS,
  apiAbilities,
  apiEvolutionChain,
  apiPokemon,
  apiSpecies,
  CHAIN_URL,
  flushPokemonDetail,
} from '../../testing/pokemon-detail';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { SessionStorageService } from '../../services/session-storage.service';
import { SoundService } from '../../sound/sound.service';
import { LAST_BALL_KEY } from './ball-inventory.service';
import { BALLS, DEFAULT_THROW } from './balls/ball-catalog';
import { CaptureAnimator } from './capture-animator';
import { CONFETTI, VIBRATE } from '../../shared/Feedback/effects-tokens';
import { ENCOUNTER_MODE, EncounterMode, WildEncounter } from '../wild-encounter';
import { CircleCatchComponent, SHINY_ODDS } from './circle-catch';
import { Point } from './throw-physics';
import { captureResultOf, capturesOf, copyOf, flushEncounter } from '../../testing/captures';
import { CaptureStore } from '../../store/capture.store';
import { flushEffects } from '../../testing/effects';
import { flushInventory, inventoryOf, settle } from '../../testing/inventory';
import { INVENTORY_URL } from '../../services/inventory.service';
import { Inventory } from '../../models/inventory.model';
import { fakeImages } from '../../testing/image';

describe('CircleCatchComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  /** Moves at once, over a scene whose distances the test decides */
  function fakeAnimator() {
    const ring = { size: vi.fn(() => 0.2), stop: vi.fn() };
    const motion = { pause: vi.fn(), resume: vi.fn(), stop: vi.fn() };
    const move = () => vi.fn(() => Promise.resolve());
    /** From the ball to the Pokémon once the ball arrives */
    const gap: Point = { x: 0, y: 0 };
    return {
      ring,
      motion,
      gap,
      startRing: vi.fn(() => ring),
      startMovement: vi.fn(() => motion),
      offset: vi.fn((_: Element, to: Element) =>
        to.hasAttribute('data-anchor') ? { x: 0, y: -200 } : { ...gap },
      ),
      drag: vi.fn(),
      snapBack: move(),
      fly: vi.fn((..._: unknown[]) => Promise.resolve()),
      miss: move(),
      impact: move(),
      absorb: move(),
      shake: vi.fn(
        (
          _stage: unknown,
          _animation: unknown,
          times: number,
          onShake = () => {},
          onTension = () => {},
        ) => {
          for (let shake = 0; shake < times; shake++) {
            if (shake === 2) {
              onTension();
            }
            onShake();
          }
          return Promise.resolve();
        },
      ),
      celebrate: move(),
      sparkle: move(),
      breakOut: move(),
      rest: vi.fn(),
      reset: vi.fn(),
    };
  }

  async function setup(
    captured: number[] = [],
    names = ['bulbasaur', 'ivysaur', 'venusaur'],
    mode: EncounterMode = 'story',
    shinyOdds = 0,
    inventory: Partial<Inventory> = {},
  ) {
    storeSession();
    // The first uncaught Pokémon appears, and balls never fail unless a test says so
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const animator = fakeAnimator();
    const vibrate = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ cached: true }).provider,
        provideRouter([]),
        WildEncounter,
        { provide: CaptureAnimator, useValue: animator },
        { provide: ENCOUNTER_MODE, useValue: mode },
        { provide: SHINY_ODDS, useValue: shinyOdds },
        { provide: VIBRATE, useValue: vibrate },
        { provide: CONFETTI, useValue: { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(CircleCatchComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(CAPTURES_URL).flush(capturesOf(captured));
    // Visitors have no effects: the account's are asked for with the first throw
    await flushEffects(
      http,
      ['poke-ball', 'master-ball'],
      [{ ballType: 'great-ball', effectId: 'master-ball' }],
    );
    http.expectOne(POKEMON_LIST_URL).flush(pokemonListResponse(...names));
    // The arcade spends no ball, so it does not ask for them
    if (mode === 'story') {
      await flushInventory(http, inventory);
    }
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const find = <T extends Element = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector);
    const button = (label: string) =>
      [...element.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
    const click = async (label: string) => {
      button(label)!.click();
      await fixture.whenStable();
    };
    const encounter = TestBed.inject(WildEncounter);
    /** Looks for a wild Pokémon, or presses a button that does, and answers the requests */
    const meet = async (label?: string, id = 1) => {
      if (label) {
        button(label)!.click();
      } else {
        encounter.search();
      }
      TestBed.tick();
      if (mode === 'story') {
        await flushEncounter(http, { pokemonId: id, shiny: shinyOdds >= 1 });
      }
      flushPokemonDetail(http, id);
      await fixture.whenStable();
    };
    const message = () => find('[data-message]')!.textContent!.trim();
    const ball = () => find<HTMLButtonElement>('[data-ball]')!;
    const pointer = (type: string, y: number, time: number, id = 1) => {
      const event = new MouseEvent(type, { clientX: 100, clientY: y, bubbles: true });
      Object.defineProperties(event, { pointerId: { value: id }, timeStamp: { value: time } });
      ball().dispatchEvent(event);
    };
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const hush = vi.spyOn(TestBed.inject(SoundService), 'hush');
    /** Sounds of the game so far, without the clicks of its buttons */
    const sounds = () =>
      play.mock.calls.map(([effect]) => effect).filter((effect) => effect !== 'select');
    /** Drags the ball upwards at the given speed, and lets go */
    const flick = async (speed = 1200) => {
      pointer('pointerdown', 500, 0);
      pointer('pointermove', 500 - speed * 0.05, 50);
      pointer('pointerup', 500 - speed * 0.05, 50);
      await fixture.whenStable();
    };
    const choose = async (name: string) => {
      find<HTMLButtonElement>('[data-change-ball]')!.click();
      await fixture.whenStable();
      [...element.querySelectorAll<HTMLButtonElement>('app-ball-dialog [data-select]')]
        .find((option) => option.textContent!.includes(name))!
        .click();
      await fixture.whenStable();
    };
    const until = async (text: string) => {
      await vi.waitFor(() => expect(message()).toBe(text));
      await fixture.whenStable();
    };

    return {
      ...{ fixture, element, http, animator, encounter, find, button, click, meet, message },
      ...{ ball, pointer, flick, choose, until, sounds, hush, vibrate },
    };
  }

  const shinyArtwork = 'https://sprites.test/artwork-shiny.png';
  /** Meets Bulbasaur with a shiny picture, so it is shiny whenever the odds say so */
  async function meetWithShinyPicture({
    fixture,
    http,
    encounter,
  }: Awaited<ReturnType<typeof setup>>) {
    const pokemon = apiPokemon();
    const sprites = {
      ...pokemon.sprites,
      other: {
        'official-artwork': {
          front_default: 'https://sprites.test/artwork.png',
          front_shiny: shinyArtwork,
        },
      },
    };
    if (encounter.mode === 'story') {
      encounter.search();
      await flushEncounter(http, { pokemonId: 1, shiny: true });
    } else {
      encounter.lookFor(1);
    }
    TestBed.tick();
    http.expectOne(`${POKEMON_URL}/1`).flush({ ...pokemon, sprites });
    http.expectOne(`${SPECIES_URL}/1`).flush(apiSpecies());
    http.expectOne(CHAIN_URL).flush(apiEvolutionChain());
    apiAbilities().forEach((ability, index) => http.expectOne(ABILITY_URLS[index]).flush(ability));
    await fixture.whenStable();
  }

  it('shows the shiny version from the start when the trainer already has the pokemon', async () => {
    const game = await setup([1], undefined, 'story', 1);
    await meetWithShinyPicture(game);
    const shown = game.find<HTMLImageElement>('app-pokemon-artwork img')!;

    expect(shown.getAttribute('src')).toBe(shinyArtwork);
    expect(shown.classList.contains('brightness-0')).toBe(false);
    expect(game.find('app-pokemon-artwork span')).toBeNull();
  });

  it('shows the normal artwork from the start when the trainer already has the pokemon', async () => {
    const game = await setup([1]);
    await game.meet();
    const shown = game.find<HTMLImageElement>('app-pokemon-artwork img')!;

    expect(shown.getAttribute('src')).toContain('official-artwork/1.png');
    expect(game.message()).toBe('A wild Bulbasaur appeared!');
    expect(shown.classList.contains('brightness-0')).toBe(false);
    expect(game.find('app-pokemon-artwork span')).toBeNull();
  });

  it('keeps a new pokemon a silhouette with a question mark', async () => {
    const game = await setup();
    await game.meet();

    expect(
      game.find<HTMLImageElement>('app-pokemon-artwork img')!.classList.contains('brightness-0'),
    ).toBe(true);
    expect(game.find('app-pokemon-artwork span')!.textContent!.trim()).toBe('?');
    expect(game.message()).toBe('A wild ??? appeared!');
  });

  it('meets every pokemon shiny for an admin with always shiny on', async () => {
    const game = await setup([1], undefined, 'arcade');
    TestBed.inject(SessionStorageService).save({
      token: ASH_SESSION.token,
      user: { ...ASH_SESSION.user, role: 'ADMIN', alwaysShiny: true },
    });
    await meetWithShinyPicture(game);

    expect(game.find<HTMLImageElement>('app-pokemon-artwork img')!.getAttribute('src')).toBe(
      shinyArtwork,
    );
  });

  it('is never shiny without a shiny picture', async () => {
    const { find, meet } = await setup([], undefined, 'story', 1);
    await meet();

    expect(find<HTMLImageElement>('app-pokemon-artwork img')!.getAttribute('src')).toContain(
      'official-artwork/1.png',
    );
  });

  it('spends a ball of the inventory on each throw in the story mode', async () => {
    const { http, find, meet, flick, until } = await setup([], undefined, 'story', 0, {
      pokeballs: [{ id: 'poke-ball', quantity: 2 }],
    });
    await meet();
    expect(find('[data-balls-left]')!.textContent).toBe('×2');

    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    await flick();

    expect(find('[data-balls-left]')!.textContent).toBe('×1');
    const spent = http.expectOne(`${INVENTORY_URL}/throws`);
    expect(spent.request.body).toEqual({ ball: 'poke-ball' });
    spent.flush(inventoryOf({ pokeballs: [{ id: 'poke-ball', quantity: 1 }] }));
    await until('Oh no! It broke free from the ball.');
    expect(find('[data-balls-left]')!.textContent).toBe('×1');
  });

  it('offers only the balls the trainer has, and takes the next one when one runs out', async () => {
    localStorage.setItem(LAST_BALL_KEY, 'dusk-ball');
    const { fixture, element, http, find, meet, flick } = await setup([], undefined, 'story', 0, {
      pokeballs: [
        { id: 'poke-ball', quantity: 3 },
        { id: 'dusk-ball', quantity: 1 },
      ],
    });
    await meet();
    find<HTMLButtonElement>('[data-change-ball]')!.click();
    await fixture.whenStable();
    expect(
      [...element.querySelectorAll('app-ball-dialog [data-left]')].map((left) =>
        left.textContent!.trim(),
      ),
    ).toEqual(['×3 left', '×1 left']);
    element.querySelector<HTMLButtonElement>('[data-close-x]')!.click();
    await fixture.whenStable();
    expect(find('[data-change-ball]')!.textContent).toContain('Dusk Ball');

    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    await flick();
    http
      .expectOne(`${INVENTORY_URL}/throws`)
      .flush(inventoryOf({ pokeballs: [{ id: 'poke-ball', quantity: 3 }] }));
    await fixture.whenStable();

    expect(find('[data-change-ball]')!.textContent).toContain('Poké Ball');
    expect(find('[data-balls-left]')!.textContent).toBe('×3');
  });

  it('draws the ball chosen all through its throw, with the default throw, even if it was the last one', async () => {
    const dusk = BALLS.find(({ name }) => name === 'dusk-ball')!;
    localStorage.setItem(LAST_BALL_KEY, 'dusk-ball');
    const { fixture, http, animator, find, meet, flick, until } = await setup(
      [],
      undefined,
      'story',
      0,
      {
        pokeballs: [
          { id: 'poke-ball', quantity: 3 },
          { id: 'dusk-ball', quantity: 1 },
        ],
      },
    );
    await meet();
    const sprite = () => find<HTMLImageElement>('[data-ball] img')!.src;
    expect(sprite()).toContain('dusk-ball.png');
    let land = () => {};
    animator.fly.mockImplementationOnce(() => new Promise<void>((resolve) => (land = resolve)));

    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    await flick();
    http
      .expectOne(`${INVENTORY_URL}/throws`)
      .flush(inventoryOf({ pokeballs: [{ id: 'poke-ball', quantity: 3 }] }));
    await fixture.whenStable();

    // No dusk ball is left, but the one in the air is still drawn as one
    expect(sprite()).toContain('dusk-ball.png');
    expect(find('[data-change-ball] img')!.getAttribute('src')).toContain('dusk-ball.png');
    // The default throw, in the colours of the dusk ball: its trail and particles look like it
    const thrown = animator.fly.mock.calls[0][1];
    expect(thrown).toEqual({ ...DEFAULT_THROW, colors: dusk.animation.colors });
    expect(thrown).toMatchObject({
      flight: 'arc',
      impact: 'flash',
      burst: 'fountain',
      trail: true,
    });

    land();
    await until('Oh no! It broke free from the ball.');
    expect(animator.impact.mock.calls[0]).toContain(thrown);
    expect(animator.absorb.mock.calls[0]).toContain(thrown);
    expect(sprite()).toContain('poke-ball.png');
  });

  it('throws a ball with the effect the account fitted to its type', async () => {
    const great = BALLS.find(({ name }) => name === 'great-ball')!;
    localStorage.setItem(LAST_BALL_KEY, 'great-ball');
    const { fixture, http, animator, meet, flick } = await setup([], undefined, 'story', 0, {
      pokeballs: [{ id: 'great-ball', quantity: 2 }],
    });
    await meet();

    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    await flick();
    http
      .expectOne(`${INVENTORY_URL}/throws`)
      .flush(inventoryOf({ pokeballs: [{ id: 'great-ball', quantity: 1 }] }));
    await fixture.whenStable();

    // The Master Ball effect, in the colours of the Great Ball
    expect(animator.fly.mock.calls[0][1]).toMatchObject({
      flight: 'corkscrew',
      impact: 'implosion',
      burst: 'spiral',
      colors: great.animation.colors,
    });
  });

  it('asks for a rescue ball when none is left, and sends to the arcade once they are spent', async () => {
    const { fixture, http, find, meet, flick } = await setup([], undefined, 'story', 0, {
      pokeballs: [],
    });
    await meet();
    const rescue = () => find('[data-message]')!.textContent!.replace(/\s+/g, ' ').trim();
    expect(rescue()).toBe('You have no Poké Balls left. Asking for a rescue ball...');

    http.expectOne(`${INVENTORY_URL}/rescue`).flush({
      granted: true,
      rescuesLeft: 4,
      inventory: inventoryOf({ pokeballs: [{ id: 'poke-ball', quantity: 1 }] }),
    });
    await settle();
    await fixture.whenStable();
    expect(rescue()).toBe('Here is a rescue Poké Ball! 4 more left today.');
    expect(find('[data-balls-left]')!.textContent).toBe('×1');

    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    await flick();
    // The last ball is gone, so another rescue is asked for once the throw is told
    expect(rescue()).toBe('You have no Poké Balls left. Asking for a rescue ball...');
    http.expectOne(`${INVENTORY_URL}/throws`).flush(inventoryOf({ pokeballs: [] }));
    await settle();
    http.expectOne(`${INVENTORY_URL}/rescue`).flush({
      granted: false,
      rescuesLeft: 0,
      inventory: inventoryOf({ pokeballs: [] }),
    });
    await settle();
    await fixture.whenStable();

    expect(rescue()).toBe('You have no Poké Balls left.');
    // The quick shop opens over the minigame to buy more
    expect(find('app-quick-shop')).not.toBeNull();
  });

  it('lets the player ask again for a rescue ball that could not be asked for', async () => {
    const { fixture, http, find, meet } = await setup([], undefined, 'story', 0, {
      pokeballs: [],
    });
    await meet();
    http.expectOne(`${INVENTORY_URL}/rescue`).flush('boom', { status: 500, statusText: 'Error' });
    await settle();
    // The inventory is asked for again, in case there were balls after all
    http.expectOne(INVENTORY_URL).flush(inventoryOf({ pokeballs: [] }));
    await settle();
    await fixture.whenStable();
    expect(find('[data-message]')!.textContent).toContain('Could not ask for a rescue ball.');

    find<HTMLButtonElement>('[data-retry-rescue]')!.click();
    await fixture.whenStable();
    http.expectOne(`${INVENTORY_URL}/rescue`).flush({
      granted: true,
      rescuesLeft: 0,
      inventory: inventoryOf({ pokeballs: [{ id: 'poke-ball', quantity: 1 }] }),
    });
    await settle();
    await fixture.whenStable();
    expect(find('[data-message]')!.textContent).toContain('0 more left today');
  });

  it('shows the landscape where the wild pokemon lives', async () => {
    const { fixture, http, find, encounter } = await setup();
    const zone = () => find('[data-habitat]')!;

    encounter.search();
    await flushEncounter(http, { pokemonId: 1 });
    TestBed.tick();
    const fire = { ...apiPokemon(), types: [{ slot: 1, type: { name: 'fire', url: '' } }] };
    http.expectOne(`${POKEMON_URL}/1`).flush(fire);
    http.expectOne(`${SPECIES_URL}/1`).flush(apiSpecies());
    http.expectOne(CHAIN_URL).flush(apiEvolutionChain());
    apiAbilities().forEach((ability, index) => http.expectOne(ABILITY_URLS[index]).flush(ability));
    await fixture.whenStable();

    expect(zone().dataset['habitat']).toBe('volcano');
  });

  it('misses when the ball arrives away from the pokemon', async () => {
    const { animator, find, ball, meet, flick, until, sounds, vibrate } = await setup();
    await meet();
    animator.gap.x = 132;

    await flick();

    await until('You missed! The ball did not touch the Pokémon.');
    expect(animator.miss).toHaveBeenCalled();
    expect(animator.absorb).not.toHaveBeenCalled();
    expect(sounds()).toEqual(['appear', 'throw', 'miss']);
    expect(vibrate).toHaveBeenCalledWith([60]);
    expect(animator.motion.pause).not.toHaveBeenCalled();
    expect(find('[data-quality]')).toBeNull();
    expect(ball().disabled).toBe(false);
  });

  it('always catches with a Master Ball, however bad the throw is', async () => {
    localStorage.setItem(LAST_BALL_KEY, 'master-ball');
    const { http, animator, meet, flick, sounds, encounter } = await setup(
      [],
      undefined,
      'story',
      0,
      { pokeballs: [{ id: 'master-ball', quantity: 1 }] },
    );
    const capture = vi.spyOn(encounter, 'capture');
    await meet();
    // Away from the Pokémon, and with the worst luck
    animator.gap.x = 500;
    vi.mocked(Math.random).mockReturnValue(0.99);

    await flick(400);
    expect(http.expectOne(`${INVENTORY_URL}/throws`).request.body).toEqual({ ball: 'master-ball' });

    await vi.waitFor(() => expect(capture).toHaveBeenCalledWith(1, 'master-ball'));
    // It flies to where the Pokémon is, from where it was let go
    expect(animator.fly.mock.calls[0][3]).toEqual({ x: 500, y: -20 });
    expect(animator.motion.pause).toHaveBeenCalled();
    expect(animator.miss).not.toHaveBeenCalled();
    expect(animator.breakOut).not.toHaveBeenCalled();
    expect(sounds()).not.toContain('miss');
  });

  it('draws the ring in front of the pokemon, as wide as the white circle', async () => {
    const { find, meet } = await setup();
    await meet();

    const ring = find('[data-ring]')!;
    const artwork = find('app-pokemon-artwork')!;
    expect(artwork.compareDocumentPosition(ring)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(ring.previousElementSibling!.className).toBe(ring.className);
  });

  it('gives no bonus for hitting outside the ring, and the pokemon can break free', async () => {
    const { animator, find, meet, flick, until, sounds } = await setup();
    const random = vi.mocked(Math.random);
    await meet();
    // On the very edge of the white circle, with the help of the margin
    animator.gap.x = 130;
    random.mockReturnValue(0.99);

    await flick();

    await until('Oh no! It broke free from the ball.');
    expect(animator.breakOut).toHaveBeenCalled();
    expect(animator.motion.resume).toHaveBeenCalled();
    expect(sounds()).toEqual(['appear', 'throw', 'hit', 'breakOut']);
    expect(find('[data-quality]')).toBeNull();
  });

  it('plays the tune of the throws, more epic the longer the streak', async () => {
    const hold = vi.spyOn(SoundService.prototype, 'holdMusic');
    const heat = vi.spyOn(SoundService.prototype, 'setIntensity');
    const { fixture } = await setup();
    expect(hold).toHaveBeenCalledWith('throw');

    for (const streak of [3, 5]) {
      fixture.componentInstance['streak'].set(streak);
      await fixture.whenStable();
    }
    expect(heat.mock.calls.flat()).toEqual([0, 1, 2]);

    fixture.destroy();
    expect(heat).toHaveBeenLastCalledWith(0);
  });

  it('changes ball in a dialog, and keeps the last one thrown in hand', async () => {
    const { element, find, meet, flick, choose } = await setup();
    await meet();
    expect(find('app-ball-dialog')).toBeNull();

    await choose('Quick Ball');
    expect(find('app-ball-dialog')).toBeNull();
    expect(find('[data-change-ball]')!.textContent).toContain('Quick Ball');
    expect(find<HTMLImageElement>('[data-ball] img')!.src).toContain('quick-ball.png');
    // Choosing is not throwing
    expect(localStorage.getItem(LAST_BALL_KEY)).toBeNull();

    find<HTMLButtonElement>('[data-change-ball]')!.click();
    TestBed.tick();
    element.querySelector<HTMLButtonElement>('[data-close-x]')!.click();
    TestBed.tick();
    expect(find('app-ball-dialog')).toBeNull();

    await flick();
    expect(localStorage.getItem(LAST_BALL_KEY)).toBe('quick-ball');
  });

  it('starts with the last ball thrown on a previous visit', async () => {
    localStorage.setItem(LAST_BALL_KEY, 'dusk-ball');
    const { find, meet } = await setup();
    await meet();

    expect(find('[data-change-ball]')!.textContent).toContain('Dusk Ball');
  });

  it('springs back when the drag is too soft or interrupted', async () => {
    const { fixture, animator, meet, message, flick, pointer, sounds } = await setup();
    await meet();

    await flick(100);
    expect(message()).toBe('Flick upwards faster to throw it.');
    expect(sounds()).toEqual(['appear', 'tooSoft']);
    expect(animator.snapBack).toHaveBeenCalledTimes(1);

    animator.drag.mockClear();
    pointer('pointerdown', 500, 0);
    // Another finger does not take over
    pointer('pointermove', 100, 10, 2);
    pointer('pointerup', 100, 10, 2);
    pointer('pointercancel', 500, 20);
    await fixture.whenStable();
    expect(animator.snapBack).toHaveBeenCalledTimes(2);
    // Only a soft flick says so
    expect(sounds()).toEqual(['appear', 'tooSoft']);
    expect(animator.drag).not.toHaveBeenCalled();
    expect(animator.fly).not.toHaveBeenCalled();
  });

  it('is thrown with Space or Enter when no other control has the focus', async () => {
    const { element, animator, ball, button, find, meet, until } = await setup();
    document.body.append(element);
    await meet();
    animator.gap.x = 132;
    const press = (target: EventTarget, key: string, repeat = false) => {
      const event = new KeyboardEvent('keydown', { key, repeat, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      return event;
    };
    expect(document.activeElement).toBe(ball());
    expect(find('[data-keys]')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Or throw it straight ahead with Space or Enter',
    );

    // Keys of other controls, and a key held down, throw nothing
    press(button('Look for another')!, ' ');
    press(find('[data-change-ball]')!, 'Enter');
    expect(press(document.body, ' ', true).defaultPrevented).toBe(true);
    expect(animator.fly).not.toHaveBeenCalled();

    expect(press(document.body, ' ').defaultPrevented).toBe(true);
    await until('You missed! The ball did not touch the Pokémon.');
    expect(animator.fly).toHaveBeenCalledTimes(1);
    element.remove();
  });

  it('can be thrown straight from the ball itself', async () => {
    const { animator, ball, meet, until } = await setup();
    await meet();
    animator.gap.x = 132;

    ball().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    await until('You missed! The ball did not touch the Pokémon.');
    expect(animator.fly.mock.calls[0].slice(2)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: -200 },
    ]);
  });

  it('loses a pokemon that flees, and the next one comes by itself', async () => {
    const game = await setup();
    const { fixture, http, animator, ball, find, button, meet, message } = game;
    const { flick, pointer, until, sounds } = game;
    const random = vi.mocked(Math.random);
    await meet();
    // The first check of the ball fails, and then it runs away
    random.mockReturnValue(0).mockReturnValueOnce(0.99);

    await flick();

    await until('The wild Pokémon fled.');
    await vi.waitFor(() => expect(sounds()).toContain('fled'), { timeout: 5000 });
    expect(sounds()).toEqual(['appear', 'throw', 'hit', 'goodThrow', 'breakOut', 'fled']);
    // The buttons stay where they are, dimmed
    expect(find<HTMLButtonElement>('[data-another]')!.disabled).toBe(true);
    expect(ball().disabled).toBe(true);
    expect(find<HTMLButtonElement>('[data-change-ball]')!.disabled).toBe(true);
    pointer('pointerdown', 500, 0);
    pointer('pointerup', 100, 50);
    ball().dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(animator.fly).toHaveBeenCalledTimes(1);

    random.mockReturnValue(0);
    // A tap ends the escape, and another one brings the next Pokémon
    find<HTMLElement>('app-round-end')!.click();
    await fixture.whenStable();
    find<HTMLElement>('app-round-end')!.click();
    await flushEncounter(http, { pokemonId: 2 });
    flushPokemonDetail(http, 2);
    await fixture.whenStable();
    expect(find('app-round-end')).toBeNull();
    expect(message()).toBe('A wild ??? appeared!');
    expect(button('Look for another')).toBeDefined();
  });

  it('forgets a throw still in the air when the player leaves', async () => {
    const { fixture, animator, meet, flick } = await setup();
    await meet();
    let land!: () => void;
    animator.fly.mockReturnValue(new Promise<void>((resolve) => (land = resolve)));

    await Promise.race([flick(), new Promise((resolve) => setTimeout(resolve, 20))]);
    fixture.destroy();
    land();
    await Promise.resolve();

    expect(animator.absorb).not.toHaveBeenCalled();
  });

  it('keeps the pokemon and its landscape until the next one is ready', async () => {
    const { fixture, http, find, button, ball, meet, message } = await setup();
    await meet();
    const habitat = () => find('[data-habitat]')!.dataset['habitat'];
    const artwork = () => find<HTMLImageElement>('app-pokemon-artwork img')!.getAttribute('src');
    const before = artwork();

    button('Look for another')!.click();
    await flushEncounter(http, { pokemonId: 2 });
    TestBed.tick();

    expect(message()).toBe('Loading details...');
    expect(artwork()).toBe(before);
    expect(find('app-type-label')).not.toBeNull();
    expect(button('Look for another')!.disabled).toBe(true);
    expect(ball().disabled).toBe(true);

    const fire = { ...apiPokemon(), types: [{ slot: 1, type: { name: 'fire', url: '' } }] };
    http.expectOne(`${POKEMON_URL}/2`).flush(fire);
    http.expectOne(`${SPECIES_URL}/2`).flush(apiSpecies());
    http.expectOne(CHAIN_URL).flush(apiEvolutionChain());
    // The abilities were already asked for by the first one
    http
      .match((request) => ABILITY_URLS.includes(request.url))
      .forEach((request, index) => request.flush(apiAbilities()[index]));
    await fixture.whenStable();

    expect(artwork()).not.toBe(before);
    expect(habitat()).toBe('volcano');
    expect(message()).toBe('A wild ??? appeared!');
    expect(ball().disabled).toBe(false);
  });

  it('does not let the player look for another while the catch is being saved', async () => {
    const { http, find, button, meet } = await setup();
    await meet();
    const another = () => find<HTMLButtonElement>('[data-another]')!;
    expect(button('Look for another')).toBe(another());
    expect(another().disabled).toBe(false);

    // The catch is on its way to the API, as after a throw that caught the Pokémon
    const saving = TestBed.inject(CaptureStore).capture('encounter-1', 1);
    TestBed.tick();

    expect(another().disabled).toBe(true);
    expect(another().outerHTML).toMatchSnapshot();

    http
      .expectOne(`${CAPTURES_URL}/encounter/encounter-1`)
      .flush(captureResultOf({ copy: copyOf({ pokemonId: 1 }), quantity: 1 }));
    expect(await saving).toBe('kept');
    TestBed.tick();
    expect(another().disabled).toBe(false);
    http.verify();
  });

  it('retries the details that could not be loaded', async () => {
    const { fixture, element, http, find, button, ball, meet } = await setup();
    const fail = async (id: number) => {
      // The other request is cancelled by the failure; taking it leaves nothing behind
      http.expectOne(`${SPECIES_URL}/${id}`);
      http.expectOne(`${POKEMON_URL}/${id}`).flush('boom', { status: 500, statusText: 'Error' });
      await fixture.whenStable();
      expect(element.querySelector('[role="alert"]')!.textContent).toContain('details');
    };
    const retry = async (id: number) => {
      find<HTMLButtonElement>('[data-retry]')!.click();
      TestBed.tick();
      flushPokemonDetail(http, id);
      await fixture.whenStable();
      expect(find('[role="alert"]')).toBeNull();
    };

    await meet();
    // With a Pokémon already there, the error takes the place of its message
    button('Look for another')!.click();
    await flushEncounter(http, { pokemonId: 2 });
    TestBed.tick();
    await fail(2);
    expect(find('[data-message]')!.textContent).toContain('details');
    await retry(2);
    expect(ball().disabled).toBe(false);
  });
});
