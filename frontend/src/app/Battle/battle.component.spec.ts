import { loadHeldItems } from '../catalog/held-items';
import { ToastService } from '../shared/Toast/toast.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { gsap } from 'gsap';
import { BattleEvent, BattleRare, ItemFate, MessageKey, SideId } from '../models/battle.model';
import { ALL_POKEMON_URL, BATTLES_URL } from '../services/battle.service';
import { SoundService } from '../sound/sound.service';
import { BattleAnimationsService } from '../shared/BattleAnimations/battle-animations.service';
import { CALM_MOTION, NO_MOTION } from '../shared/reduced-motion';
import { PHONE_SCREEN } from '../shared/phone-screen';
import { TurnResponse } from '../models/battle.model';
import { battleOf, memberOf, moveOf, statsOf, turnOf } from '../testing/battle';
import { finishAnimations } from '../testing/game-speed';
import { CONFETTI } from '../shared/Feedback/effects-tokens';
import { FeedbackService } from '../shared/Feedback/feedback.service';
import { snapshotHtml } from '../testing/html';
import { pokemonListResponse } from '../testing/pokemon';
import { ASH_SESSION, storeSession } from '../testing/session';
import { BattleComponent } from './battle.component';
import { STARTER_URL } from '../services/starter.service';
import { StarterStore } from '../store/starter.store';
import { starterChoice } from '../testing/starter';
import { ONGOING_KEY } from './ongoing-battle';
import { BattleDirector } from './battle-director';
import { fakeImages } from '../testing/image';
import { ImagePreloaderService } from '../services/image-preloader.service';

describe('BattleComponent', () => {
  // The pauses of a battle add up to seconds: every timeout fires on the next tick instead
  beforeEach(() => {
    const later = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((done: () => void) =>
      later(done)) as typeof setTimeout);
    // GSAP reads computed styles, which jsdom takes tens of milliseconds to cascade
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (element) => (element as HTMLElement).style,
    );
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  /** Not `whenStable`: the header asks for things these specs never answer */
  async function settle(fixture: ComponentFixture<BattleComponent>) {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  async function setup({ loggedIn = true, phone = false, calm = true } = {}) {
    storeSession(loggedIn ? ASH_SESSION : null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        fakeImages({ cached: true }).provider,
        { provide: CALM_MOTION, useValue: () => calm },
        { provide: NO_MOTION, useValue: () => calm },
        { provide: PHONE_SCREEN, useValue: () => phone },
        { provide: CONFETTI, useValue: { fire: vi.fn(), clear: vi.fn(), textShape: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(BattleComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const director = fixture.debugElement.injector.get(BattleDirector);
    return { fixture, http, element, director };
  }

  function answerNames(http: HttpTestingController) {
    http.expectOne(ALL_POKEMON_URL).flush(pokemonListResponse('bulbasaur', 'ivysaur'));
  }

  /** Runs every animation and wait until the screen is waiting for the player, or done */
  async function play(fixture: ComponentFixture<BattleComponent>, director: BattleDirector) {
    await finishAnimations(
      (async () => {
        do {
          await new Promise((resolve) => setTimeout(resolve, 20));
          // Whoever is fought waits for the player before the battle
          director.proceed();
        } while (director.busy());
      })(),
    );
    await settle(fixture);
  }

  async function started(options: Parameters<typeof setup>[0] = {}, battle = battleOf()) {
    const screen = await setup(options);
    screen.http.expectOne(BATTLES_URL).flush(battle);
    answerNames(screen.http);
    await play(screen.fixture, screen.director);
    const click = async (selector: string) => {
      screen.element.querySelector<HTMLElement>(selector)!.click();
      await settle(screen.fixture);
    };
    const messages: string[] = [];
    const set = screen.director.message.set.bind(screen.director.message);
    screen.director.message.set = (text: string) => {
      if (text) {
        messages.push(text);
      }
      set(text);
    };
    const turn = async (
      events: BattleEvent[],
      after = battleOf({ version: 2 }),
      extra: Partial<TurnResponse> = {},
    ) => {
      await click('[data-fight]');
      await click('[data-move="scratch"]');
      const request = screen.http.expectOne(`${BATTLES_URL}/7/turn`);
      request.flush({
        ...turnOf(events, after),
        ...(after.phase === 'ENDED' ? { wallet: { pokedollars: 14, shinyTokens: 0 } } : {}),
        ...extra,
      });
      await play(screen.fixture, screen.director);
    };
    return { ...screen, click, turn, messages };
  }

  const main = (element: HTMLElement) => element.querySelector<HTMLElement>('.bt-root')!;

  it('asks a visitor to log in', async () => {
    const { element, http } = await setup({ loggedIn: false });

    http.expectNone(BATTLES_URL);
    expect(element.querySelector('[data-guest]')).not.toBeNull();
    expect(snapshotHtml(main(element))).toMatchSnapshot();
  });

  it('leads to the Box without a team, and lets a failure be retried', async () => {
    const { fixture, element, http } = await setup();
    http
      .expectOne(BATTLES_URL)
      .flush({ error: 'no', code: 'NO_TEAM' }, { status: 409, statusText: 'Conflict' });
    answerNames(http);
    await new Promise((resolve) => setTimeout(resolve));
    await settle(fixture);

    expect(element.querySelector('[data-no-team]')).not.toBeNull();
    expect(snapshotHtml(main(element))).toMatchSnapshot();
  });

  it('brings out both Pokémon and waits for the player', async () => {
    const { element, director } = await started();

    expect(director.menu()).toBe('main');
    expect(element.querySelector('[data-message]')!.textContent).toContain('#4');
    expect(snapshotHtml(element.querySelector('[data-bt="scene"]')!)).toMatchSnapshot();
  });

  it('keeps the frame at its own measures, with nothing scaled to fit', async () => {
    for (const phone of [false, true]) {
      TestBed.resetTestingModule();
      const { element } = await started({ phone });
      const frame = element.querySelector<HTMLElement>('[data-testid="game-frame"]')!;

      expect(frame.classList.contains(phone ? 'pg-gm' : 'pg-gd')).toBe(true);
      expect(element.querySelector('.bt-arena')).toBeNull();
      for (const part of [frame, element.querySelector<HTMLElement>('[data-bt="scene"]')!]) {
        expect(part.style.transform).toBe('');
      }
      // The block under the scene is there with its message and its three actions
      expect(element.querySelectorAll('.pg-blk > .pg-say').length).toBe(1);
      expect(element.querySelectorAll('.pg-blk > .pg-act > button').length).toBe(3);
    }
  });

  it('shows the HP they have from the start, with no filling', async () => {
    const hurt = battleOf();
    hurt.player.members[0] = memberOf({ hp: 20 });
    const drained: number[] = [];
    const { director, element } = await setup().then(async (screen) => {
      const set = screen.director.shown.set.bind(screen.director.shown);
      screen.director.shown.set = (battle) => {
        if (battle) {
          drained.push(battle.player.members[0].hp);
        }
        set(battle);
      };
      screen.http.expectOne(BATTLES_URL).flush(hurt);
      answerNames(screen.http);
      await play(screen.fixture, screen.director);
      return screen;
    });

    expect(new Set(drained)).toEqual(new Set([20]));
    expect(director.menu()).toBe('main');
    expect(element.querySelector('[data-bt="mebox"] [data-bt="hpnum"]')!.textContent).toContain(
      '20/41',
    );
  });

  it('lets Fight and Pokémon be used while the question is still being written', async () => {
    const { fixture, http, element, director } = await setup({ calm: false });
    http.expectOne(BATTLES_URL).flush(battleOf());
    answerNames(http);
    await play(fixture, director);

    expect(element.querySelector<HTMLButtonElement>('[data-fight]')!.disabled).toBe(false);
    expect(element.querySelector<HTMLButtonElement>('[data-party]')!.disabled).toBe(false);

    element.querySelector<HTMLElement>('[data-party]')!.click();
    const asked = director.message();
    await new Promise((resolve) => setTimeout(resolve, 50));
    // What was being written stops, and does not write over the new text
    expect(director.message()).toBe(asked);
    fixture.destroy();
  });

  it('tells what a healing move gives back over the box of HP', async () => {
    const { turn, director, element } = await started();
    const healed: (number | undefined)[] = [];
    const set = director.heal.set.bind(director.heal);
    director.heal.set = (value) => {
      set(value);
      healed.push(value?.amount);
    };

    await turn([
      { type: 'heal', side: 'PLAYER', amount: 11, hp: 41 },
      { type: 'heal', side: 'RIVAL', amount: 4, hp: 30 },
    ]);

    expect(healed).toEqual([11, undefined, 4, undefined]);
    expect(element.querySelector('[data-bt="heal"]')).toBeNull();
  });

  it('tells a turn in order and keeps the state the server says', async () => {
    const { turn, messages, element, click, director } = await started({ phone: true });

    await click('[data-party]');
    await click('[data-close]');
    await click('[data-fight]');
    await click('[data-back]');
    messages.length = 0;

    await turn([
      { type: 'move', side: 'PLAYER', move: 'scratch' },
      { type: 'damage', side: 'RIVAL', amount: 9, hp: 23, source: 'MOVE' },
      { type: 'critical', side: 'RIVAL' },
      { type: 'effectiveness', side: 'RIVAL', multiplier: 2 },
      { type: 'effectiveness', side: 'RIVAL', multiplier: 0.5 },
      { type: 'statusApplied', side: 'RIVAL', status: 'BURN' },
      { type: 'move', side: 'RIVAL', move: 'tackle' },
      { type: 'miss', side: 'RIVAL' },
      { type: 'move', side: 'RIVAL', move: 'growl' },
      { type: 'miss', side: 'RIVAL' },
      { type: 'statChange', side: 'PLAYER', stat: 'ATTACK', change: -1, stage: -1 },
      { type: 'statChange', side: 'PLAYER', stat: 'SPEED', change: 1, stage: 1 },
      { type: 'statChange', side: 'PLAYER', stat: 'DEFENSE', change: 0, stage: -6 },
      { type: 'statusActive', side: 'RIVAL', status: 'BURN' },
      { type: 'damage', side: 'RIVAL', amount: 2, hp: 21, source: 'BURN' },
      { type: 'statusActive', side: 'PLAYER', status: 'CONFUSION' },
      { type: 'message', side: 'PLAYER', key: 'HURT_ITSELF' },
      { type: 'damage', side: 'PLAYER', amount: 35, hp: 6, source: 'CONFUSION' },
      { type: 'damage', side: 'PLAYER', amount: 1, hp: 5, source: 'RECOIL' },
      { type: 'heal', side: 'PLAYER', amount: 10, hp: 15 },
      { type: 'statusActive', side: 'PLAYER', status: 'SLEEP' },
      { type: 'message', side: 'PLAYER', key: 'ASLEEP' },
      { type: 'statusCured', side: 'PLAYER', status: 'SLEEP' },
    ]);

    expect(messages).toMatchSnapshot();
    expect(director.menu()).toBe('main');
    expect(element.querySelector('app-team-dialog')).toBeNull();
  });

  /** Every banner shown from now on */
  function bannersOf(director: BattleDirector) {
    const banners: string[] = [];
    const update = director.banners.update.bind(director.banners);
    director.banners.update = (change) => {
      update(change);
      for (const { side, name, ability } of director.banners()) {
        const banner = `${side} ${name} ${ability}`;
        if (!banners.includes(banner)) {
          banners.push(banner);
        }
      }
    };
    return banners;
  }

  it('announces the abilities and tells what they do', async () => {
    const { turn, messages, element, director } = await started();
    const banners = bannersOf(director);
    messages.length = 0;

    const after = battleOf({ version: 2 });
    after.player.members[0] = memberOf({ status: 'PARALYSIS', stages: { ATTACK: -1 } });
    await turn(
      [
        { type: 'ability', side: 'RIVAL', pokemonId: 19, ability: 'intimidate' },
        { type: 'statChange', side: 'PLAYER', stat: 'ATTACK', change: -1, stage: -1 },
        { type: 'ability', side: 'RIVAL', pokemonId: 19, ability: 'static' },
        { type: 'statusApplied', side: 'PLAYER', status: 'PARALYSIS' },
        { type: 'ability', side: 'RIVAL', pokemonId: 19, ability: 'flame-body' },
        { type: 'statusApplied', side: 'PLAYER', status: 'BURN' },
        { type: 'ability', side: 'PLAYER', pokemonId: 4, ability: 'blaze' },
        { type: 'boost', side: 'PLAYER', moveType: 'fire' },
        { type: 'boost', side: 'PLAYER', moveType: 'water' },
        { type: 'ability', side: 'PLAYER', pokemonId: 4, ability: 'speed-boost' },
        { type: 'statChange', side: 'PLAYER', stat: 'SPEED', change: 1, stage: 1 },
        { type: 'ability', side: 'RIVAL', pokemonId: 19, ability: 'rough-skin' },
        { type: 'damage', side: 'PLAYER', amount: 5, hp: 36, source: 'ABILITY' },
        { type: 'message', side: 'PLAYER', key: 'DISABLED', move: 'scratch' },
        { type: 'message', side: 'RIVAL', key: 'TRACED', ability: 'blaze' },
        { type: 'message', side: 'RIVAL', key: 'STATS_CLEARED' },
      ],
      after,
    );

    expect(messages).toMatchSnapshot();
    expect(banners).toMatchSnapshot();
    expect(
      [...element.querySelectorAll('.mebox .pg-stg')].map((chip) =>
        chip.getAttribute('aria-label'),
      ),
    ).toContain('Attack −1');
  });

  it('tells the weather and the terrain, and keeps what the server says', async () => {
    const { turn, messages, element, director } = await started();
    const banners = bannersOf(director);
    const weathers: unknown[] = [];
    const set = director.weather.set.bind(director.weather);
    director.weather.set = (value) => {
      weathers.push(value);
      set(value);
    };
    messages.length = 0;

    await turn(
      [
        { type: 'ability', side: 'RIVAL', pokemonId: 19, ability: 'drizzle' },
        { type: 'weather', phase: 'start', id: 'rain', turns: 5 },
        { type: 'move', side: 'PLAYER', move: 'electric-terrain' },
        { type: 'terrain', phase: 'start', id: 'electric', turns: 5 },
        { type: 'damage', side: 'PLAYER', amount: 2, hp: 39, source: 'SANDSTORM' },
        { type: 'heal', side: 'PLAYER', amount: 2, hp: 41, source: 'GRASSY_TERRAIN' },
        { type: 'weather', phase: 'turn', id: 'rain', turns: 1 },
        { type: 'weather', phase: 'end', id: 'rain' },
        { type: 'terrain', phase: 'turn', id: 'electric', turns: 4 },
      ],
      battleOf({ version: 2, terrain: { id: 'electric', turns: 4 } }),
    );

    expect(banners).toEqual(['RIVAL #19 DRIZZLE']);
    expect(messages).toMatchSnapshot();
    expect(weathers.slice(0, 3)).toEqual([
      // Already there with the animation of the ability
      { id: 'rain', turns: 5 },
      { id: 'rain', turns: 1 },
      { id: 'rain', turns: 1, ending: true },
    ]);
    // Faded away by now
    expect(director.weather()).toBeNull();
    expect(director.terrain()).toEqual({ id: 'electric', turns: 4 });
    expect(element.querySelector('.hb-ind')!.getAttribute('aria-label')).toBe(
      'Electric Terrain, 4 turns',
    );
  });

  it('shows the weather a battle has when it goes on after a reload', async () => {
    sessionStorage.setItem(ONGOING_KEY, JSON.stringify({ mode: 'story', gained: 0 }));
    const screen = await setup();
    screen.http
      .expectOne(`${BATTLES_URL}/current?mode=story`)
      .flush(battleOf({ weather: { id: 'strongWinds' } }));
    answerNames(screen.http);
    await play(screen.fixture, screen.director);

    expect(screen.director.weather()).toEqual({ id: 'strongWinds' });
    expect(screen.element.querySelector('.hb-ind')!.getAttribute('aria-label')).toBe(
      'Strong winds',
    );
  });

  it('plays the entry abilities after both come out, from unchanged stats', async () => {
    const battle = battleOf({
      events: [
        { type: 'ability', side: 'RIVAL', pokemonId: 19, ability: 'intimidate' },
        { type: 'statChange', side: 'PLAYER', stat: 'ATTACK', change: -1, stage: -1 },
        { type: 'ability', side: 'PLAYER', pokemonId: 4, ability: 'imposter' },
        { type: 'transform', side: 'PLAYER', pokemonId: 19, shiny: false },
      ],
    });
    battle.player.members[0] = memberOf({
      stages: { ATTACK: -1 },
      transformedInto: { pokemonId: 19, shiny: false },
    });
    const screen = await setup();
    const shown: unknown[] = [];
    const banners = bannersOf(screen.director);
    const set = screen.director.shown.set.bind(screen.director.shown);
    screen.director.shown.set = (next) => {
      shown.push(next?.player.members[0].stages);
      set(next);
    };
    screen.http.expectOne(BATTLES_URL).flush(battle);
    answerNames(screen.http);
    await play(screen.fixture, screen.director);

    expect(shown.find((stages) => stages !== undefined)).toEqual({});
    expect(banners).toHaveLength(2);
    expect(screen.director.shown()!.player.members[0].stages).toEqual({ ATTACK: -1 });
    expect(screen.director.message()).toContain('transformed');
  });

  it('asks who comes out after a fainted one, and sends it out without calling back', async () => {
    const { turn, messages, element, click, http, director, fixture } = await started();
    const fallen = battleOf({ phase: 'REPLACING', version: 2 });
    fallen.player.members[0] = memberOf({ hp: 0 });

    await turn([{ type: 'fainted', side: 'PLAYER' }], fallen);
    expect(element.querySelector('app-team-dialog')).not.toBeNull();
    expect(element.querySelector('[data-close]')).toBeNull();

    messages.length = 0;
    await click('[data-slot="1"]');
    const request = http.expectOne(`${BATTLES_URL}/7/turn`);
    expect(request.request.body).toEqual({ version: 2, action: { type: 'switch', index: 1 } });
    const after = {
      ...fallen,
      phase: 'CHOOSING' as const,
      player: { ...fallen.player, active: 1 },
    };
    request.flush(turnOf([{ type: 'switch', side: 'PLAYER', from: 0, to: 1 }], after));
    await play(fixture, director);

    expect(messages).toMatchSnapshot();
  });

  it('calls back a Pokémon that can still fight, on both sides', async () => {
    const { turn, messages } = await started();
    const after = battleOf({ version: 2 });
    after.player.active = 1;
    after.rival.active = 1;

    await turn(
      [
        { type: 'switch', side: 'PLAYER', from: 0, to: 1 },
        { type: 'switch', side: 'RIVAL', from: 0, to: 1 },
      ],
      after,
    );

    expect(messages).toMatchSnapshot();
  });

  it('turns into the rival with Transform, with its back sprite and moves', async () => {
    const { turn, messages, element, director } = await started();
    const after = battleOf({ version: 2 });
    after.player.members[0] = memberOf({
      transformedInto: { pokemonId: 19, shiny: false },
      moves: [moveOf('tackle', 5), moveOf('quick-attack', 5)],
    });

    await turn(
      [
        { type: 'move', side: 'PLAYER', move: 'transform' },
        { type: 'transform', side: 'PLAYER', pokemonId: 19, shiny: false },
        { type: 'move', side: 'RIVAL', move: 'tackle' },
        { type: 'miss', side: 'RIVAL' },
      ],
      after,
    );

    expect(element.querySelector('[data-bt="me"] img')!.getAttribute('src')).toContain('back/19');
    expect(director.message()).toContain('#4 transformed into #19');
    expect(messages).toMatchSnapshot();
  });

  it('tells a rival that transforms, and forgets it once it leaves', async () => {
    const { turn, messages, element } = await started();
    const after = battleOf({ version: 2 });
    after.rival.active = 1;

    await turn(
      [
        { type: 'transform', side: 'RIVAL', pokemonId: 4, shiny: false },
        { type: 'switch', side: 'RIVAL', from: 0, to: 1 },
        { type: 'message', side: 'RIVAL', key: 'DRAGGED_OUT' },
      ],
      after,
    );

    expect(element.querySelector('[data-bt="foe"] img')!.getAttribute('src')).toContain('/16.');
    expect(messages).toMatchSnapshot();
  });

  it('changes form in a flash, with the banner of its ability or with its animation alone', async () => {
    const { turn, messages, element, director } = await started();
    const banners = bannersOf(director);
    const played = vi.spyOn(TestBed.inject(BattleAnimationsService), 'playAbility');
    const after = battleOf({ version: 2 });
    after.player.members[0] = memberOf({ sprite: '10013', types: ['fire'] });
    after.rival.members[0] = memberOf({ pokemonId: 19, sprite: '10017', types: ['psychic'] });

    await turn(
      [
        { type: 'ability', side: 'PLAYER', pokemonId: 4, ability: 'forecast' },
        { type: 'form', side: 'PLAYER', form: 'sunny', sprite: '10013', types: ['fire'] },
        {
          type: 'form',
          side: 'RIVAL',
          form: 'zen',
          sprite: '10017',
          types: ['psychic'],
          ability: 'zen-mode',
        },
      ],
      after,
    );

    const image = (side: string) =>
      element.querySelector(`[data-bt="${side}"] img`)!.getAttribute('src');
    expect(image('me')).toContain('animated/back/10013.gif');
    expect(image('foe')).toContain('animated/10017.gif');
    expect(banners).toHaveLength(1);
    expect(played.mock.calls.map(([ability]) => ability)).toEqual(['forecast', 'zen-mode']);
    expect(messages).toMatchSnapshot();
  });

  it('takes the type of its move with Protean before using it, also when it then misses', async () => {
    const { turn, messages, director } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    const done = (id: string) => (messages.push(`[${id}]`), Promise.resolve(true));
    vi.spyOn(animations, 'playAbility').mockImplementation(done);
    vi.spyOn(animations, 'playMove').mockImplementation(done);
    const changes: BattleEvent[] = [
      { type: 'ability', side: 'PLAYER', pokemonId: 4, ability: 'protean' },
      { type: 'message', side: 'PLAYER', key: 'TYPE_CHANGED', pokemonType: 'fire' },
    ];
    const types: string[] = [];
    const patched = vi.spyOn(director.shown, 'set');
    await turn([
      { type: 'move', side: 'PLAYER', move: 'ember' },
      ...changes,
      { type: 'damage', side: 'RIVAL', amount: 4, hp: 28, source: 'MOVE' },
      { type: 'move', side: 'PLAYER', move: 'ember' },
      ...changes,
      { type: 'miss', side: 'PLAYER' },
    ]);
    patched.mock.calls.forEach(([battle]) => types.push(battle!.player.members[0].types.join()));

    expect(types).toContain('fire');
    expect(messages).toMatchSnapshot();
  });

  it('shows its own one in disguise as who it looks like, but for its team, until it is found out', async () => {
    const { turn, messages, element, director } = await started();
    const disguise = { pokemonId: 16, shiny: false, nickname: 'Real', gender: 'male' } as const;
    const sent = battleOf({ version: 2 });
    sent.player.active = 1;
    sent.player.members[1] = { ...sent.player.members[1], disguise };

    await turn([{ type: 'switch', side: 'PLAYER', from: 0, to: 1, disguise }], sent);
    const image = () => element.querySelector('[data-bt="me"] img')!.getAttribute('src');
    expect(image()).toContain('back/16.');
    expect(element.querySelector('[data-bt="mebox"] [data-name]')!.textContent).toBe('REAL');
    const own = director.shown()!.player.members[1];
    expect(director.name(own)).toBe('REAL');
    expect(director.trueName(own)).not.toBe('REAL');

    const found = battleOf({ version: 3 });
    found.player.active = 1;
    const { pokemonId, shiny, types, hp, maxHp } = own;
    await turn(
      [{ type: 'unmasked', side: 'PLAYER', index: 1, pokemonId, shiny, types, hp, maxHp }],
      found,
    );
    expect(image()).toContain(`back/${pokemonId}.`);
    expect(messages).toMatchSnapshot();
  });

  it('puts a rival found out in its place, and who it looked like back in its own', async () => {
    const { turn, element, director } = await started();
    const played = vi.spyOn(TestBed.inject(BattleAnimationsService), 'playAbility');
    const teams: unknown[] = [];
    const set = director.shown.set.bind(director.shown);
    vi.spyOn(director.shown, 'set').mockImplementation((battle) => {
      set(battle);
      const { active, members } = battle!.rival;
      teams.push(
        [active, ...members.map((it) => `${it.nickname ?? it.pokemonId} ${it.hp}`)].join(),
      );
    });
    const after = battleOf({ version: 2 });

    await turn(
      [
        // Its HP come with it, as it may not be who was there
        { type: 'switch', side: 'RIVAL', from: 0, to: 1, hp: 11, maxHp: 44, status: 'BURN' },
        {
          type: 'unmasked',
          side: 'RIVAL',
          index: 0,
          pokemonId: 92,
          shiny: false,
          nickname: 'Liar',
          types: ['ghost'],
          hp: 9,
          maxHp: 36,
        },
        { type: 'damage', side: 'RIVAL', amount: 1, hp: 8, source: 'BURN' },
      ],
      after,
    );

    expect(played).toHaveBeenCalledWith(
      'illusion',
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
    expect([...new Set(teams)]).toMatchSnapshot();
    expect(element.querySelector('[data-bt="foebox"]')).not.toBeNull();
  });

  it('asks who comes out after Teleport, with the moves behind and no way to close', async () => {
    const { turn, element, director } = await started({ phone: true });
    const after = battleOf({ version: 2, phase: 'REPLACING' });
    after.player.leavingWith = 'teleport';

    await turn([{ type: 'move', side: 'PLAYER', move: 'teleport' }], after);

    expect(director.menu()).toBe('moves');
    expect(director.message()).toContain('used TELEPORT. Choose a Pokémon.');
    expect(element.querySelector('app-battle-menu')!.hasAttribute('inert')).toBe(true);
    expect(element.querySelector('[data-close]')).toBeNull();
    expect(snapshotHtml(element.querySelector('app-team-dialog')!)).toMatchSnapshot();
  });

  it('asks who comes out after an Eject Button, also after a reload', async () => {
    const after = battleOf({ version: 2, phase: 'REPLACING' });
    after.player.members[0] = memberOf({ spentItem: 'eject-button' });
    const { turn, element, director, messages } = await started({ phone: true });

    await turn(
      [{ type: 'item', side: 'PLAYER', pokemonId: 4, item: 'eject-button', spent: true }],
      after,
    );

    const note = () => element.querySelector('app-team-dialog p')!.textContent!.trim();
    expect(messages).toContain('#4 leaves the battle with its Eject Button!');
    expect(director.message()).toBe('#4 is coming back! Choose a Pokémon.');
    expect(note()).toBe('#4 returns to its Poké Ball and the Pokémon you choose comes out.');
    expect(element.querySelector('[data-close]')).toBeNull();

    await director.resume(after, 0);
    expect(director.message()).toBe('#4 is coming back! Choose a Pokémon.');
    expect(director.party()).toBe(true);
  });

  it('asks who comes out after U-turn, by its name', async () => {
    const { turn, director, element } = await started();
    const after = battleOf({ version: 2, phase: 'REPLACING' });
    after.player.leavingWith = 'u-turn';

    await turn([{ type: 'move', side: 'PLAYER', move: 'u-turn' }], after);

    expect(director.message()).toMatch(/^#4 goes back after using U.TURN\. Choose a Pokémon\.$/);
    expect(element.querySelector('app-team-dialog p')!.textContent!.trim()).toBe(
      '#4 returns to its Poké Ball and the Pokémon you choose comes out.',
    );
  });

  it('asks who a Revival Blessing is for, among those that have fainted', async () => {
    const { turn, click, http, director, element, messages, fixture } = await started();
    const after = battleOf({ version: 2, phase: 'REPLACING' });
    after.player.reviving = true;
    after.player.members[1] = memberOf({ pokemonId: 1, hp: 0 });

    await turn([{ type: 'move', side: 'PLAYER', move: 'revival-blessing' }], after);

    expect(director.message()).toBe('Choose who #4 brings back.');
    expect(element.querySelector('app-team-dialog h2')!.textContent!.trim()).toBe(
      'Choose who to revive',
    );
    const slot = (index: number) =>
      element.querySelector<HTMLButtonElement>(`[data-slot="${index}"]`)!;
    expect([slot(0).disabled, slot(1).disabled]).toEqual([true, false]);

    await click('[data-slot="1"]');
    const back = battleOf({ version: 3 });
    http
      .expectOne(`${BATTLES_URL}/7/turn`)
      .flush(turnOf([{ type: 'revived', side: 'PLAYER', index: 1, hp: 12 }], back));
    await play(fixture, director);
    expect(messages).toContain('BULBASAUR was revived!');
    expect(element.querySelector('app-team-dialog')).toBeNull();
  });

  it('puts a doll in front of who is behind a Substitute until it breaks', async () => {
    const { turn, messages, director } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    let standing = 0;
    vi.spyOn(animations, 'stand').mockImplementation(async (id, { attackerIsRival }) => () => {
      standing++;
      messages.push(`[${id} ${attackerIsRival ? 'rival' : 'player'}]`);
      return { stop: () => void standing-- };
    });
    vi.spyOn(animations, 'playEffect').mockImplementation(async (id, _stage, _signal, links) => {
      messages.push(`[${id}]`);
      links?.shown?.();
      links?.over?.();
      return true;
    });
    const behind = battleOf({ version: 2 });
    behind.rival.members[0] = { ...behind.rival.members[0], substitute: true };

    await turn(
      [
        { type: 'substitute', side: 'RIVAL', phase: 'start' },
        { type: 'substitute', side: 'RIVAL', phase: 'hit' },
      ],
      behind,
    );
    expect(standing).toBe(1);
    // It is there after a reload too
    await director.resume(behind, 0);
    expect(standing).toBe(1);

    await turn([{ type: 'substitute', side: 'RIVAL', phase: 'broken' }], battleOf({ version: 3 }));
    expect(standing).toBe(0);
    expect(messages.filter((text) => !text.startsWith('What'))).toMatchSnapshot();
  });

  it('gives the Substitute to who comes out with it, and takes it away with who faints', async () => {
    const { turn, director } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    let standing = 0;
    vi.spyOn(animations, 'stand').mockImplementation(async () => () => {
      standing++;
      return { stop: () => void standing-- };
    });
    const after = battleOf({ version: 2 });
    after.player.active = 1;
    after.player.members[1] = { ...after.player.members[1], substitute: true };
    await turn([{ type: 'switch', side: 'PLAYER', from: 0, to: 1, substitute: true }], after);
    expect(standing).toBe(1);

    director.menu.set('main');
    const fallen = battleOf({ version: 3, phase: 'REPLACING' });
    fallen.player.active = 1;
    fallen.player.members[1] = memberOf({ pokemonId: 1, hp: 0 });
    await director.playTurn(turnOf([{ type: 'fainted', side: 'PLAYER' }], fallen));
    expect(standing).toBe(0);
  });

  it('tells what the moves of two turns, the guards and the wishes do', async () => {
    const { turn, messages } = await started();
    await turn(
      (['PLAYER', 'RIVAL'] as const).flatMap((side): BattleEvent[] => [
        ...(
          [
            'SPRANG_UP',
            'FLEW_UP',
            'VANISHED_PHANTOM',
            'VANISHED_SHADOW',
            'CHARGING_ELECTRO_SHOT',
            'CHARGING_FREEZE_SHOCK',
            'CHARGING_GEOMANCY',
            'CHARGING_ICE_BURN',
            'CHARGING_METEOR_BEAM',
            'CHARGING_RAZOR_WIND',
            'CHARGING_SOLAR_BLADE',
            'TUCKED_HEAD',
            'TAKEN_UP',
            'TOO_HEAVY',
            'HELD_ALOFT',
            'LET_GO',
            'CAME_DOWN',
            'REAPPEARED',
            'CRAFTY_SHIELD_UP',
            'CRAFTY_SHIELD_HELD',
            'MAT_BLOCK_UP',
            'MAT_BLOCK_HELD',
            'COAT_UP',
            'LYING_IN_WAIT',
            'JOKE',
            'WISH_FULFILLED',
            'MOON_GRANTED',
          ] as const
        ).map((key) => ({ type: 'message' as const, side, key })),
        { type: 'message', side, key: 'GIVEN_BACK', move: 'growl' },
        { type: 'message', side, key: 'SNATCHED', move: 'growl' },
        { type: 'damage', side, amount: 4, hp: 20, source: 'SPIKY_SHIELD' },
      ]),
    );
    expect(messages).toMatchSnapshot();
  });

  it('keeps asking who comes out when the switch cannot be sent', async () => {
    const { turn, click, http, element, fixture, director } = await started();
    await turn(
      [{ type: 'move', side: 'PLAYER', move: 'teleport' }],
      battleOf({ version: 2, phase: 'REPLACING' }),
    );

    await click('[data-slot="1"]');
    http.expectOne(`${BATTLES_URL}/7/turn`).flush('', { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    await play(fixture, director);

    expect(element.querySelector('app-team-dialog')).not.toBeNull();
  });

  it('says it can only Struggle when Teleport has nobody to change to', async () => {
    const cornered = battleOf();
    cornered.player.members[0] = memberOf({ moves: [moveOf('teleport', 20, 20, true)] });
    const { director } = await started({}, cornered);

    expect(director.message()).toContain('It can only use STRUGGLE.');
  });

  it('leaves the box of a Pokémon that faints from its Self-Destruct', async () => {
    const { turn, messages, element } = await started();
    const after = battleOf({ version: 2, phase: 'REPLACING' });
    after.player.members[0] = memberOf({ hp: 0 });

    await turn(
      [
        { type: 'move', side: 'PLAYER', move: 'self-destruct' },
        { type: 'miss', side: 'PLAYER' },
        { type: 'damage', side: 'PLAYER', amount: 41, hp: 0, source: 'SELF_DESTRUCT' },
        { type: 'fainted', side: 'PLAYER', cause: 'self-destruct' },
      ],
      after,
    );

    expect(messages).toMatchSnapshot();
    expect(element.querySelector<HTMLElement>('[data-bt="mebox"]')!.style.opacity).not.toBe('0');
    expect(element.querySelector('[data-bt="mebox"] [data-bt="hpnum"]')!.textContent).toContain(
      '0/41',
    );
    expect(element.querySelector('app-team-dialog')).not.toBeNull();
  });

  it('tells the new damages and messages of a chain of turns', async () => {
    const { turn, messages } = await started();

    await turn([
      { type: 'message', side: 'PLAYER', key: 'RECHARGING' },
      { type: 'move', side: 'RIVAL', move: 'high-jump-kick' },
      { type: 'miss', side: 'RIVAL' },
      { type: 'damage', side: 'RIVAL', amount: 16, hp: 16, source: 'CRASH' },
      { type: 'message', side: 'PLAYER', key: 'TRAPPED' },
      { type: 'damage', side: 'PLAYER', amount: 5, hp: 36, source: 'TRAP' },
      { type: 'message', side: 'RIVAL', key: 'FUTURE_SIGHT_HIT' },
    ]);

    expect(messages).toMatchSnapshot();
  });

  it('waits for the sprites of the two Pokémon before they come out, and of an evolution', async () => {
    const screen = await setup();
    const waits: { files: string[]; arrive: () => void }[] = [];
    vi.spyOn(TestBed.inject(ImagePreloaderService), 'arrival').mockImplementation(
      (urls) =>
        new Promise((arrive) => {
          waits.push({ files: urls.map((url) => url.split('/animated/')[1]), arrive });
        }),
    );
    screen.http.expectOne(BATTLES_URL).flush(battleOf());
    answerNames(screen.http);
    const playing = play(screen.fixture, screen.director);
    await vi.waitFor(() => expect(waits).toHaveLength(1));
    const { player, rival } = battleOf();
    expect(waits[0].files).toEqual([
      `back/${player.members[player.active].pokemonId}.gif`,
      `${rival.members[rival.active].pokemonId}.gif`,
    ]);
    for (let turn = 0; turn < 50; turn++) {
      await new Promise((resolve) => setTimeout(resolve));
    }
    expect(screen.director.busy()).toBe(true);
    // Every other one is there at once
    vi.mocked(TestBed.inject(ImagePreloaderService).arrival).mockResolvedValue();
    waits[0].arrive();
    await playing;
    expect(screen.director.menu()).toBe('main');

    let show: () => void = () => undefined;
    const arrival = vi
      .mocked(TestBed.inject(ImagePreloaderService).arrival)
      .mockClear()
      .mockImplementation(() => new Promise((resolve) => (show = resolve)));
    const over = battleOf({ version: 2, phase: 'ENDED', outcome: 'WON' });
    const told = finishAnimations(
      screen.director.playTurn(
        turnOf(
          [
            {
              type: 'evolution',
              index: 0,
              from: 1,
              to: 2,
              before: statsOf(22),
              after: statsOf(26),
            },
          ],
          over,
        ),
      ),
    );
    await vi.waitFor(() => expect(arrival).toHaveBeenCalled());
    expect(arrival.mock.calls[0][0].map((url) => url.split('/animated/')[1])).toEqual([
      '1.gif',
      '2.gif',
      'back/2.gif',
    ]);
    expect(screen.director.evolution()).toBeNull();
    show();
    await told;
    expect(screen.director.menu()).toBe('over');
  });

  it('celebrates a win: experience, level, result and then the evolution', async () => {
    const { turn, messages, element, director } = await started();
    const after = battleOf({ version: 2, phase: 'ENDED', outcome: 'WON', streak: 3 });
    after.player.members[0] = memberOf({
      pokemonId: 2,
      level: 16,
      experience: 4,
      experienceToNext: 96,
      maxHp: 43,
      hp: 43,
    });
    after.rival.members.forEach((member) => (member.hp = 0));

    await turn(
      [
        { type: 'fainted', side: 'RIVAL' },
        { type: 'experience', index: 0, amount: 100, level: 16, experience: 4 },
        { type: 'levelUp', index: 0, level: 16, before: statsOf(20), after: statsOf(22) },
        { type: 'evolution', index: 0, from: 1, to: 2, before: statsOf(22), after: statsOf(26) },
        { type: 'rewards', reputation: 15, money: 14 },
        { type: 'end', outcome: 'WON' },
      ],
      after,
    );

    expect(messages).toMatchSnapshot();
    expect(director.menu()).toBe('over');
    // Once the new stats have been read, what the battle gave and the way on take the block
    expect(element.querySelector('app-stats-card')).toBeNull();
    expect(element.querySelector('app-evolution-layer')).toBeNull();
    expect(element.querySelector<HTMLButtonElement>('[data-again]')!.disabled).toBe(false);
  });

  it('gives experience and levels to one on the bench without touching the one out', async () => {
    const { turn, messages, element, director } = await started();
    const after = battleOf({ version: 2 });
    after.player.members[1] = {
      ...after.player.members[1],
      level: 15,
      experience: 10,
      experienceToNext: 90,
      maxHp: 41,
      hp: 41,
    };
    const exp = vi.spyOn(director.exp, 'set');
    const float = vi.spyOn(TestBed.inject(FeedbackService), 'float');
    const showStats = vi.spyOn(director.stats, 'set');

    await turn(
      [
        { type: 'experience', index: 1, amount: 120, level: 15, experience: 10 },
        { type: 'levelUp', index: 1, level: 15, before: statsOf(20), after: statsOf(23) },
      ],
      after,
    );

    expect(messages).toMatchSnapshot();
    expect(exp).not.toHaveBeenCalled();
    expect(float).not.toHaveBeenCalled();
    expect(showStats).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'level', subtitle: expect.stringContaining('#25') }),
    );
    expect(element.querySelector('.mebox')!.textContent).toContain('15');
    expect(director.exp()).toBe(85);
  });

  /** The panel of experience of the team, as it was each time it was put away */
  function panels({ fixture, director, element }: Awaited<ReturnType<typeof started>>) {
    const seen: string[][] = [];
    const markup: string[] = [];
    const set = director.teamExperience.set.bind(director.teamExperience);
    director.teamExperience.set = (rows) => {
      if (!rows && director.teamExperience()) {
        fixture.detectChanges();
        const panel = element.querySelector<HTMLElement>('app-team-experience')!;
        seen.push(
          [...panel.querySelectorAll('li')].map((row) =>
            [...row.querySelectorAll('.tx-who b, .tx-who span, [data-gain]')]
              .map((part) => part.textContent!.trim())
              .join(' '),
          ),
        );
        markup.push(snapshotHtml(panel));
      }
      set(rows);
    };
    return { seen, markup };
  }

  const gain = (index: number, amount: number, experience: number, level = 15) =>
    ({ type: 'experience', index, amount, level, experience }) as const;

  it('has no panel when only the one fighting gets experience', async () => {
    const screen = await started();
    const { seen } = panels(screen);

    await screen.turn([gain(0, 5, 90)]);

    expect(seen).toEqual([]);
  });

  it('shows the whole team after the one fighting, with the fainted ones', async () => {
    const screen = await started();
    const { seen, markup } = panels(screen);

    await screen.turn([gain(0, 240, 90), gain(1, 120, 95, 14)]);

    expect(seen).toEqual([
      ['#4 Lv. 15 +240 EXP', '#25 Lv. 14 +120 EXP', 'Bulbasaur Lv. 13 Fainted'],
    ]);
    expect(markup).toMatchSnapshot();
    expect(screen.director.teamExperience()).toBeNull();
  });

  it('says which one of the team is at the top level', async () => {
    const battle = battleOf();
    battle.player.members[2] = memberOf({ pokemonId: 1, level: 100, experienceToNext: 0 });
    const screen = await started({}, battle);
    const { seen } = panels(screen);
    const after = battleOf({ version: 2 });
    after.player.members[2] = battle.player.members[2];

    await screen.turn([gain(0, 240, 90), gain(1, 120, 95, 14)], after);

    expect(seen[0][2]).toBe('Bulbasaur Lv. 100 Max level');
  });

  it('tells the level of one on the bench once the panel has filled its bar', async () => {
    const screen = await started();
    const { seen } = panels(screen);
    const after = battleOf({ version: 2 });
    after.player.members[1] = { ...after.player.members[1], level: 15, experienceToNext: 90 };
    const showStats = vi.spyOn(screen.director.stats, 'set');

    await screen.turn(
      [
        gain(0, 5, 90),
        gain(1, 120, 10),
        { type: 'levelUp', index: 1, level: 15, before: statsOf(20), after: statsOf(23) },
      ],
      after,
    );

    expect(seen[0][1]).toBe('#25 Lv. 15 +120 EXP');
    expect(showStats).toHaveBeenCalledWith(expect.objectContaining({ kind: 'level' }));
  });

  it('shows a panel for each rival beaten in the same turn', async () => {
    const screen = await started();
    const { seen } = panels(screen);

    await screen.turn([gain(0, 5, 90), gain(1, 10, 20), gain(0, 6, 96), gain(1, 12, 32)]);

    expect(seen.map((rows) => rows[1])).toEqual(['#25 Lv. 14 +10 EXP', '#25 Lv. 14 +12 EXP']);
  });

  it('keeps the experience of one on the bench for when it comes out', async () => {
    const { turn, director } = await started();
    const after = battleOf({ version: 2 });
    after.player.active = 1;
    after.player.members[1] = { ...after.player.members[1], experience: 25, experienceToNext: 75 };

    await turn(
      [
        { type: 'experience', index: 1, amount: 40, level: 14, experience: 25 },
        { type: 'switch', side: 'PLAYER', from: 0, to: 1 },
      ],
      after,
    );

    expect(director.exp()).toBe(25);
  });

  it('evolves one on the bench once the battle is over', async () => {
    const { turn, messages, director } = await started();
    const after = battleOf({ version: 2, phase: 'ENDED', outcome: 'WON' });

    await turn(
      [
        { type: 'fainted', side: 'RIVAL' },
        { type: 'experience', index: 0, amount: 5, level: 15, experience: 90 },
        { type: 'experience', index: 1, amount: 100, level: 15, experience: 4 },
        { type: 'levelUp', index: 1, level: 15, before: statsOf(20), after: statsOf(22) },
        { type: 'evolution', index: 1, from: 25, to: 26, before: statsOf(22), after: statsOf(26) },
        { type: 'end', outcome: 'WON' },
      ],
      after,
    );

    expect(messages).toMatchSnapshot();
    expect(director.menu()).toBe('over');
  });

  it('tells what a Pokémon leaves behind on evolving, right after it', async () => {
    const { turn, messages } = await started();
    const after = battleOf({ version: 2, phase: 'ENDED', outcome: 'WON' });
    const evolution = {
      type: 'evolution' as const,
      index: 0,
      from: 1,
      to: 2,
      before: statsOf(22),
      after: statsOf(26),
    };

    await turn(
      [
        { type: 'fainted', side: 'RIVAL' },
        { ...evolution, shed: 1 },
        { type: 'end', outcome: 'WON' },
      ],
      after,
    );

    const evolved = messages.findIndex((message) => message.includes('evolved into'));
    expect(messages[evolved + 1]).toBe('And a BULBASAUR has appeared in your Box!');
  });

  it('tells what those of the Camp went up and evolved, once the battle is over', async () => {
    const { turn, messages, http, element } = await started();
    const one = { copyId: 9, shiny: false, gained: 40 };

    await turn(
      [{ type: 'end', outcome: 'WON' }],
      battleOf({ version: 2, phase: 'ENDED', outcome: 'WON' }),
      {
        camp: [
          { ...one, pokemonId: 1, nickname: null, fromLevel: 15, level: 16, evolvedTo: 2 },
          { ...one, pokemonId: 2, nickname: 'Ivy', fromLevel: 8, level: 9 },
          { ...one, pokemonId: 1, nickname: 'Quiet', fromLevel: 30, level: 30 },
        ],
      },
    );

    expect(messages).toMatchSnapshot();
    expect(messages.join()).not.toContain('Quiet');
    expect(element.querySelector('app-result-card')).not.toBeNull();
    http.expectNone(BATTLES_URL);
  });

  it('says that the Protected streak has kept the streak of a lost battle', async () => {
    const { turn, element } = await started();

    await turn(
      [{ type: 'end', outcome: 'LOST' }],
      battleOf({ version: 2, phase: 'ENDED', outcome: 'LOST', streak: 4 }),
      { streakProtected: true },
    );

    expect(snapshotHtml(element.querySelector('app-result-card')!)).toMatchSnapshot();
  });

  it('turns grey the ball of each Pokémon the trainer loses, and has none in the wild', async () => {
    const { turn, element } = await started();
    const lost = () =>
      [...element.querySelectorAll('.foebox [data-rival-balls] i')].map((ball) =>
        ball.classList.contains('pg-ko'),
      );
    expect(lost()).toEqual([false, false]);
    expect(element.querySelector('.mebox [data-rival-balls]')).toBeNull();

    const after = battleOf({ version: 2 });
    after.rival.members[0].hp = 0;
    after.rival.active = 1;
    await turn(
      [
        { type: 'fainted', side: 'RIVAL' },
        { type: 'switch', side: 'RIVAL', from: 0, to: 1 },
      ],
      after,
    );
    expect(lost()).toEqual([false, true]);

    TestBed.resetTestingModule();
    const wild = await started({}, battleOf({ mode: 'arcade', trainer: null }));
    expect(wild.element.querySelector('[data-rival-balls]')).toBeNull();
  });

  it('shows what a lost battle left and offers another one', async () => {
    const { turn, element, click, http } = await started();
    const after = battleOf({ version: 2, phase: 'ENDED', outcome: 'LOST', streak: 0 });

    await turn([{ type: 'end', outcome: 'LOST' }], after);
    expect(snapshotHtml(element.querySelector('app-result-card')!)).toMatchSnapshot();

    await click('[data-again]');
    http.expectOne(BATTLES_URL);
  });

  it('brings a wild Pokémon in without a ball, grows without a level and lets the player flee', async () => {
    const wild = battleOf({ mode: 'arcade', trainer: undefined, canFlee: true });
    const { turn, messages, element } = await started({}, wild);
    expect(element.querySelector('[data-flee]')).not.toBeNull();

    await turn(
      [
        { type: 'experience', index: 0, amount: 5, level: 15, experience: 90 },
        { type: 'message', side: 'PLAYER', key: 'FLED' },
        { type: 'end', outcome: 'FLED' },
      ],
      battleOf({ ...wild, version: 2, phase: 'ENDED', outcome: 'FLED' }),
    );

    expect(messages).toMatchSnapshot();
    expect(element.querySelector('app-result-card')).toBeNull();
  });

  it('offers to start again when the battle is over for the server', async () => {
    const { click, http, element, fixture } = await started();

    await click('[data-fight]');
    await click('[data-move="scratch"]');
    http
      .expectOne(`${BATTLES_URL}/7/turn`)
      .flush({ error: 'old', code: 'STALE_VERSION' }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    await click('[data-error] button');

    http.expectOne(BATTLES_URL);
    expect(element.querySelector('[data-error]')).toBeNull();
  });

  it('keeps the battle when a turn cannot be sent, so it can be tried again', async () => {
    const { click, http, fixture, director } = await started();

    await click('[data-fight]');
    await click('[data-move="scratch"]');
    http.expectOne(`${BATTLES_URL}/7/turn`).flush('', { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    await play(fixture, director);

    expect(director.menu()).toBe('main');
  });

  it('starts no other battle until the starter is chosen', async () => {
    const { turn, click, http } = await started();
    const known = TestBed.inject(StarterStore).whenKnown();
    http.expectOne(STARTER_URL).flush(starterChoice(false));
    await known;
    await turn(
      [{ type: 'end', outcome: 'LOST' }],
      battleOf({ version: 2, phase: 'ENDED', outcome: 'LOST', streak: 0 }),
    );

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await click('[data-again]');
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/starter');
    http.expectNone(BATTLES_URL);
  });

  it('asks before leaving a battle, and goes on when the player stays', async () => {
    const { fixture, element, http, click } = await started();

    const answer = fixture.componentInstance.canLeave() as Promise<boolean>;
    expect(fixture.componentInstance.canLeave()).toBe(answer);
    await settle(fixture);
    await click('[data-stay]');

    expect(await answer).toBe(false);
    expect(element.querySelector('app-leave-dialog')).toBeNull();
    http.expectNone(`${BATTLES_URL}/7`);
    expect(sessionStorage.getItem(ONGOING_KEY)).not.toBeNull();
  });

  it('gives the battle up', async () => {
    const { fixture, http, click } = await started();
    const answer = fixture.componentInstance.canLeave() as Promise<boolean>;
    await settle(fixture);
    await click('[data-leave]');
    // The notices close at once here
    const notice = vi.spyOn(TestBed.inject(ToastService), 'success');
    const request = http.expectOne(`${BATTLES_URL}/7`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ berries: [{ index: 0, berry: 'sitrus-berry', left: 0, holds: true }] });

    expect(await answer).toBe(true);
    await loadHeldItems();
    await settle(fixture);
    expect(notice.mock.calls).toEqual([['#4’s Sitrus Berry: it holds the last one.']]);
    expect(sessionStorage.getItem(ONGOING_KEY)).toBeNull();
    expect(fixture.componentInstance.canLeave()).toBe(true);
  });

  it('stays in the battle when giving it up cannot be sent', async () => {
    const { fixture, http, click } = await started();

    const answer = fixture.componentInstance.canLeave() as Promise<boolean>;
    await settle(fixture);
    await click('[data-leave]');
    http.expectOne(`${BATTLES_URL}/7`).flush('', { status: 500, statusText: 'Server Error' });

    expect(await answer).toBe(false);
    expect(sessionStorage.getItem(ONGOING_KEY)).not.toBeNull();
  });

  it('lets a battle that is over be left without asking', async () => {
    const { turn, fixture } = await started();

    await turn(
      [{ type: 'end', outcome: 'LOST' }],
      battleOf({ version: 2, phase: 'ENDED', outcome: 'LOST' }),
    );

    expect(fixture.componentInstance.canLeave()).toBe(true);
    expect(sessionStorage.getItem(ONGOING_KEY)).toBeNull();
  });

  it('keeps the experience won, to go on with after a reload', async () => {
    const { turn } = await started();

    await turn([{ type: 'experience', index: 0, amount: 5, level: 15, experience: 90 }]);

    expect(JSON.parse(sessionStorage.getItem(ONGOING_KEY)!)).toEqual({ mode: 'story', gained: 5 });
  });

  it('goes on with the battle after a reload, without the entrance', async () => {
    sessionStorage.setItem(ONGOING_KEY, JSON.stringify({ mode: 'story', gained: 5 }));
    const { fixture, http, element, director } = await setup();

    http.expectOne(`${BATTLES_URL}/current?mode=story`).flush(battleOf({ version: 3 }));
    answerNames(http);
    await play(fixture, director);

    http.expectNone(BATTLES_URL);
    expect(director.menu()).toBe('main');
    expect(element.querySelector('[data-bt="mebox"] [data-bt="hpnum"]')!.textContent).toContain(
      '41/41',
    );
  });

  it('goes home when the battle of before a reload cannot be had back', async () => {
    sessionStorage.setItem(ONGOING_KEY, JSON.stringify({ mode: 'story', gained: 0 }));
    const home = vi.fn().mockResolvedValue(true);
    const { fixture, http } = await setup();
    TestBed.inject(Router).navigateByUrl = home;

    http
      .expectOne(`${BATTLES_URL}/current?mode=story`)
      .flush('', { status: 404, statusText: 'Not Found' });
    answerNames(http);
    await new Promise((resolve) => setTimeout(resolve));
    await settle(fixture);

    expect(home).toHaveBeenCalledWith('/');
    expect(sessionStorage.getItem(ONGOING_KEY)).toBeNull();
  });

  it('plays the battle at the chosen speed, until the screen is left', async () => {
    const { fixture, click } = await started();

    await click('[data-speed="2"]');
    expect(gsap.globalTimeline.timeScale()).toBe(2);

    fixture.destroy();
    expect(gsap.globalTimeline.timeScale()).toBe(1);
  });

  it('writes letter by letter and stops with the screen', async () => {
    const { fixture, http, director } = await setup({ calm: false });
    http.expectOne(BATTLES_URL).flush(battleOf());
    answerNames(http);
    const written = new Set<string>();
    await finishAnimations(
      (async () => {
        while (written.size < 4) {
          await new Promise((resolve) => setTimeout(resolve, 5));
          written.add(director.message());
        }
      })(),
    );

    fixture.destroy();
    expect([...written].slice(0, 4)).toMatchSnapshot();
  });

  it('plays a move of two turns part by part, and leaves nothing when the battle is left', async () => {
    const { turn, fixture } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    const wait = { settled: vi.fn(() => Promise.resolve()), stop: vi.fn() };
    vi.spyOn(animations, 'prepareWait').mockResolvedValue(() => wait);
    const own = vi
      .spyOn(animations, 'playOwn')
      .mockImplementation(async (_id, _stage, _signal, links) => {
        links?.shown?.();
        links?.over?.();
        return true;
      });
    const dives: BattleEvent = { type: 'message', key: 'DIVED', side: 'RIVAL' };

    // It hides while the player chooses
    await turn([dives]);
    expect(wait.stop).not.toHaveBeenCalled();
    await turn([
      { type: 'move', side: 'RIVAL', move: 'dive' },
      { type: 'damage', side: 'PLAYER', amount: 4, hp: 20, source: 'MOVE' },
    ]);
    expect(wait.settled).toHaveBeenCalled();
    expect(wait.stop).toHaveBeenCalled();

    await turn([dives]);
    await turn([
      { type: 'move', side: 'RIVAL', move: 'dive' },
      { type: 'miss', side: 'RIVAL' },
    ]);
    expect(own.mock.calls.map(([id, stage]) => [id, stage.attackerIsRival])).toEqual([
      ['dive:1', true],
      ['dive:2', true],
      ['dive:1', true],
      ['dive:fail', true],
    ]);

    await turn([dives]);
    wait.stop.mockClear();
    fixture.destroy();
    expect(wait.stop).toHaveBeenCalled();
  });

  it('plays what a trapping move does each turn and when it lets go', async () => {
    const { turn } = await started();
    const own = vi.spyOn(TestBed.inject(BattleAnimationsService), 'playOwn');
    const trap: BattleEvent[] = [
      { type: 'damage', side: 'RIVAL', amount: 4, hp: 20, source: 'TRAP' },
      { type: 'message', key: 'TRAP_ENDED', side: 'RIVAL' },
    ];

    // Nobody knows what holds it, as after a reload
    await turn(trap);
    expect(own.mock.calls).toEqual([]);

    await turn([
      { type: 'move', side: 'PLAYER', move: 'fire-spin' },
      { type: 'message', key: 'TRAPPED', side: 'RIVAL' },
      ...trap,
      ...trap,
    ]);
    expect(own.mock.calls.map(([id, stage]) => [id, stage.attackerIsRival])).toEqual([
      ['fire-spin:n', false],
      ['fire-spin:free', false],
    ]);
  });

  const EVERYTHING: BattleEvent[] = [
    { type: 'move', side: 'PLAYER', move: 'ember' },
    { type: 'damage', side: 'RIVAL', amount: 4, hp: 28, source: 'MOVE' },
    { type: 'effectiveness', side: 'RIVAL', multiplier: 2 },
    { type: 'statusApplied', side: 'RIVAL', status: 'BURN' },
    { type: 'move', side: 'RIVAL', move: 'tackle' },
    { type: 'miss', side: 'RIVAL' },
    { type: 'damage', side: 'PLAYER', amount: 1, hp: 40, source: 'MOVE' },
    { type: 'critical', side: 'PLAYER' },
    { type: 'move', side: 'PLAYER', move: 'growl' },
    { type: 'damage', side: 'PLAYER', amount: 1, hp: 39, source: 'MOVE' },
    { type: 'effectiveness', side: 'PLAYER', multiplier: 0.5 },
    { type: 'damage', side: 'PLAYER', amount: 1, hp: 38, source: 'RECOIL' },
    { type: 'damage', side: 'PLAYER', amount: 1, hp: 37, source: 'SANDSTORM' },
    { type: 'heal', side: 'PLAYER', amount: 1, hp: 38 },
    { type: 'heal', side: 'PLAYER', amount: 1, hp: 39, source: 'GRASSY_TERRAIN' },
    { type: 'statusActive', side: 'RIVAL', status: 'BURN' },
    { type: 'damage', side: 'RIVAL', amount: 2, hp: 26, source: 'BURN' },
    { type: 'message', side: 'PLAYER', key: 'HURT_ITSELF' },
    { type: 'damage', side: 'PLAYER', amount: 5, hp: 34, source: 'CONFUSION' },
    { type: 'statusCured', side: 'PLAYER', status: 'SLEEP' },
    { type: 'statusCured', side: 'PLAYER', status: 'FREEZE' },
    { type: 'statusCured', side: 'PLAYER', status: 'CONFUSION' },
    { type: 'statChange', side: 'PLAYER', stat: 'SPEED', change: 1, stage: 1 },
    { type: 'statChange', side: 'PLAYER', stat: 'SPEED', change: 2, stage: 3 },
    { type: 'statChange', side: 'PLAYER', stat: 'SPEED', change: -1, stage: 2 },
    { type: 'statChange', side: 'PLAYER', stat: 'SPEED', change: -2, stage: 0 },
    { type: 'statChange', side: 'PLAYER', stat: 'SPEED', change: 0, stage: 6 },
    { type: 'message', side: 'PLAYER', key: 'NO_EFFECT' },
    { type: 'message', side: 'PLAYER', key: 'FLINCHED' },
    { type: 'message', side: 'PLAYER', key: 'INFATUATED' },
    { type: 'message', side: 'PLAYER', key: 'IMMOBILIZED_BY_LOVE' },
    { type: 'message', side: 'PLAYER', key: 'ENDURED' },
    { type: 'ability', side: 'RIVAL', pokemonId: 19, ability: 'static' },
    { type: 'statusApplied', side: 'PLAYER', status: 'PARALYSIS' },
  ];

  it('shows the own effect of everything that happens, on the one it happens to', async () => {
    const { turn } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    const seen: string[] = [];
    const who = (rival: boolean) => (rival ? 'rival' : 'player');
    vi.spyOn(animations, 'playEffect').mockImplementation(async (id, stage) => {
      seen.push(`${id} ${who(stage.attackerIsRival)}`);
      return true;
    });
    vi.spyOn(animations, 'playMove').mockImplementation(async (move, _stage, _signal, blow) => {
      seen.push(`${move} with ${blow}`);
      return !!blow;
    });
    vi.spyOn(animations, 'playStatus').mockImplementation(async (id, stage, _signal, moment) => {
      seen.push(`${moment} ${id} ${who(stage.attackerIsRival)}`);
      return true;
    });
    const hit = vi.spyOn(animations, 'hit');

    await turn(EVERYTHING);

    expect(seen).toMatchSnapshot();
    expect(hit).not.toHaveBeenCalled();
  });

  /** What happens on each side of the field, on both */
  const ON_THE_FIELD: BattleEvent[] = (['PLAYER', 'RIVAL'] as const).flatMap((side) => [
    ...(['reflect', 'light-screen', 'safeguard', 'mist', 'tailwind'] as const).flatMap((id) => [
      { type: 'barrier' as const, side, id, phase: 'start' as const },
      ...(id === 'tailwind'
        ? []
        : [{ type: 'barrier' as const, side, id, phase: 'hold' as const }]),
      { type: 'barrier' as const, side, id, phase: 'end' as const },
    ]),
    { type: 'barrier', side, id: 'reflect', phase: 'broken' },
    { type: 'barrier', side, id: 'light-screen', phase: 'broken' },
    { type: 'hazard', side, id: 'spikes', phase: 'start', layers: 2 },
    { type: 'hazard', side, id: 'stealth-rock', phase: 'start', layers: 1 },
    { type: 'hazard', side, id: 'toxic-spikes', phase: 'start', layers: 1 },
    { type: 'damage', side, amount: 1, hp: 30, source: 'SPIKES' },
    { type: 'damage', side, amount: 1, hp: 29, source: 'STEALTH_ROCK' },
    { type: 'statusApplied', side, status: 'POISON', hazard: 'toxic-spikes' },
    { type: 'hazard', side, id: 'toxic-spikes', phase: 'absorbed' },
    { type: 'hazard', side, id: 'spikes', phase: 'end' },
    { type: 'hazard', side, id: 'stealth-rock', phase: 'end' },
    ...(
      [
        'SHIELD_UP',
        'SHIELDED',
        'BRACED',
        'QUICK_GUARD_UP',
        'QUICK_GUARD_HELD',
        'WIDE_GUARD_UP',
        'WIDE_GUARD_HELD',
        'FELL_FOR_FEINT',
        'ALL_STATS_CLEARED',
        'DRIVEN_AWAY',
      ] as const
    ).map((key) => ({ type: 'message' as const, side, key })),
    { type: 'message', side, key: 'GRAVITY_STOPS', move: 'splash' },
    { type: 'room', id: 'gravity', phase: 'start' },
    { type: 'room', id: 'gravity', phase: 'end' },
    { type: 'room', id: 'wonder-room', phase: 'start' },
    { type: 'room', id: 'wonder-room', phase: 'end' },
  ]);

  it('tells barriers, hazards, guards and rooms, each with its effect on its side', async () => {
    const { turn, messages, element } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    vi.spyOn(animations, 'playEffect').mockImplementation(async (id, stage) => {
      messages.push(`[${id} ${stage.attackerIsRival ? 'rival' : 'player'}]`);
      return true;
    });
    const status = vi.spyOn(animations, 'playStatus');

    await turn(ON_THE_FIELD);

    expect(messages).toMatchSnapshot();
    // The spikes are what poisons it
    expect(status).not.toHaveBeenCalled();
    expect(element.querySelector('.hb-ind')).toBeNull();
  });

  it('keeps a card for each hazard while it is there, also after a reload', async () => {
    const cards = (element: HTMLElement) =>
      [...element.querySelectorAll('.hb-hazards')].map(
        (list) =>
          `${list.getAttribute('aria-label')}: ${[...list.children].map((card) => card.getAttribute('aria-label')).join(', ')}`,
      );
    const { turn, director, element } = await started();
    const seen: unknown[] = [];
    const set = director.shown.set.bind(director.shown);
    director.shown.set = (battle) => {
      set(battle);
      seen.push(battle?.rival.hazards);
    };
    const laid = battleOf({ version: 2, weather: { id: 'rain', turns: 4 } });
    laid.player.hazards = { 'stealth-rock': 1 };
    laid.rival.hazards = { spikes: 2 };
    await turn([{ type: 'hazard', side: 'RIVAL', id: 'spikes', phase: 'start', layers: 2 }], laid);
    expect(seen).toContainEqual({ spikes: 2 });
    const shown = [
      "Hazards on the rival's side: Spikes, 2 layers",
      'Hazards on your side: Stealth Rock',
    ];
    expect(cards(element)).toEqual(shown);
    expect(element.querySelectorAll('.hb-ind')).toHaveLength(3);

    TestBed.resetTestingModule();
    sessionStorage.setItem(ONGOING_KEY, JSON.stringify({ mode: 'story', gained: 0 }));
    const again = await setup();
    again.http.expectOne(`${BATTLES_URL}/current?mode=story`).flush(laid);
    answerNames(again.http);
    await play(again.fixture, again.director);
    expect(cards(again.element)).toEqual(shown);
  });

  const cardsOf = (element: HTMLElement) =>
    [...element.querySelectorAll('.hb-inds')].map((side) =>
      [...side.querySelectorAll('.hb-ind')].map((card) => card.getAttribute('aria-label')),
    );

  it('keeps a card for each barrier and each room, with its turns after a reload', async () => {
    const after = battleOf({ version: 2, rooms: { 'trick-room': 4, 'fairy-lock': 1 } });
    after.player.barriers = { 'aurora-veil': 4 };
    after.rival.barriers = { 'lucky-chant': 1 };
    const { turn, element, messages } = await started();
    await turn(
      [
        { type: 'room', id: 'trick-room', phase: 'start' },
        { type: 'room', id: 'fairy-lock', phase: 'start' },
        { type: 'barrier', side: 'PLAYER', id: 'aurora-veil', phase: 'start' },
        { type: 'barrier', side: 'RIVAL', id: 'lucky-chant', phase: 'start' },
      ],
      after,
    );
    const shown = [
      ['Trick Room, 4 turns', 'Fairy Lock, Last turn', 'Lucky Chant, Last turn'],
      ['Aurora Veil, 4 turns'],
    ];
    expect(cardsOf(element)).toEqual(shown);

    // The lock goes away without a word
    messages.length = 0;
    await turn(
      [
        { type: 'barrier', side: 'RIVAL', id: 'lucky-chant', phase: 'end' },
        { type: 'room', id: 'trick-room', phase: 'end' },
        { type: 'room', id: 'fairy-lock', phase: 'end' },
      ],
      battleOf({ version: 3 }),
    );
    expect(messages).toEqual([
      'The opposing team’s Lucky Chant wore off.',
      'The twisted dimensions returned to normal.',
      expect.any(String),
    ]);

    TestBed.resetTestingModule();
    sessionStorage.setItem(ONGOING_KEY, JSON.stringify({ mode: 'story', gained: 0 }));
    const again = await setup();
    again.http.expectOne(`${BATTLES_URL}/current?mode=story`).flush(after);
    answerNames(again.http);
    await play(again.fixture, again.director);
    expect(cardsOf(again.element)).toEqual(shown);
  });

  it('tells what the last moves of the field do, and moves or clears its cards', async () => {
    const { turn, messages, director } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    vi.spyOn(animations, 'playEffect').mockImplementation(async (id, stage) => {
      messages.push(`[${id} ${stage.attackerIsRival ? 'rival' : 'player'}]`);
      return true;
    });
    const sides: string[] = [];
    const show = director.shown.set.bind(director.shown);
    vi.spyOn(director.shown, 'set').mockImplementation((battle) => {
      show(battle);
      const on = [battle!.player, battle!.rival].map(({ hazards, barriers }) =>
        Object.keys({ ...barriers, ...hazards }).join('+'),
      );
      if (sides.at(-1) !== on.join(' | ')) {
        sides.push(on.join(' | '));
      }
    });

    await turn([
      { type: 'hazard', side: 'PLAYER', id: 'sticky-web', phase: 'start', layers: 1 },
      { type: 'hazard', side: 'PLAYER', id: 'sticky-web', phase: 'stepped', layers: 1 },
      { type: 'hazard', side: 'RIVAL', id: 'spikes', phase: 'start', layers: 1 },
      { type: 'barrier', side: 'RIVAL', id: 'aurora-veil', phase: 'start' },
      { type: 'barrier', side: 'RIVAL', id: 'reflect', phase: 'start' },
      { type: 'barrier', side: 'RIVAL', id: 'light-screen', phase: 'start' },
      { type: 'barrier', side: 'RIVAL', id: 'aurora-veil', phase: 'hold' },
      { type: 'message', side: 'PLAYER', key: 'COURTS_CHANGED' },
      { type: 'barrier', side: 'PLAYER', id: 'reflect', phase: 'broken' },
      { type: 'barrier', side: 'PLAYER', id: 'light-screen', phase: 'broken' },
      { type: 'barrier', side: 'PLAYER', id: 'aurora-veil', phase: 'broken' },
      { type: 'hazard', side: 'PLAYER', id: 'spikes', phase: 'blown' },
      { type: 'hazard', side: 'RIVAL', id: 'sticky-web', phase: 'blown' },
      { type: 'damage', side: 'PLAYER', amount: 2, hp: 30, source: 'HAIL' },
      { type: 'message', side: 'PLAYER', key: 'HAPPY_HOUR' },
      { type: 'message', side: 'RIVAL', key: 'CELEBRATED' },
      { type: 'message', side: 'RIVAL', key: 'INSTRUCTED', move: 'ember' },
    ]);

    expect(messages).toMatchSnapshot();
    expect(sides).toMatchSnapshot();
  });

  it('asks who takes the baton, and leaves it the stats', async () => {
    const { turn, director, element } = await started({ phone: true });
    const waiting = battleOf({ version: 2, phase: 'REPLACING' });
    waiting.player.passing = true;
    await turn([{ type: 'move', side: 'PLAYER', move: 'baton-pass' }], waiting);
    expect(element.querySelector('app-team-dialog')!.textContent).toContain(
      'gets its stat changes',
    );
    expect(director.menu()).toBe('moves');
    expect(director.message()).toContain('used BATON PASS. Choose a Pokémon.');

    const passed: unknown[] = [];
    const set = director.shown.set.bind(director.shown);
    director.shown.set = (battle) => {
      set(battle);
      const { stages, confused } = battle!.rival.members[battle!.rival.active];
      passed.push({ stages, confused });
    };
    const after = battleOf({ version: 3 });
    const switched = {
      type: 'switch',
      side: 'RIVAL',
      from: 0,
      to: 0,
      stages: { ATTACK: 2 },
      confused: true,
    } as const;
    await director.playTurn({ events: [switched], battle: after });
    expect(passed).toContainEqual({ stages: { ATTACK: 2 }, confused: true });
  });

  it('tells what moves leave on a Pokémon, each with its effect on its side', async () => {
    const { turn, messages } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    const log = (id: string, { attackerIsRival }: { attackerIsRival: boolean }) => {
      messages.push(`[${id} ${attackerIsRival ? 'rival' : 'player'}]`);
      return Promise.resolve(true);
    };
    vi.spyOn(animations, 'playEffect').mockImplementation(log);
    vi.spyOn(animations, 'playOwn').mockImplementation(log);
    const status = vi.spyOn(animations, 'playStatus');
    const hit = vi.spyOn(animations, 'hit');

    await turn(
      (['PLAYER', 'RIVAL'] as const).flatMap((side): BattleEvent[] => {
        const other = side === 'PLAYER' ? 'RIVAL' : 'PLAYER';
        return [
          ...(
            [
              'SEEDED',
              'SEED_GONE',
              'CURSED',
              'DROWSY',
              'TAUNTED',
              'TAUNT_ENDED',
              'ENCORE_ENDED',
              'ABILITY_GONE',
              'WORRIED',
              'SOAKED',
              'CANNOT_LEAVE',
              'SEALING',
              'BOND_READY',
              'BOND_TAKES',
              'PERISH_SONG',
            ] as const
          ).map((key) => ({ type: 'message' as const, side, key })),
          ...(
            [
              'ENCORED',
              'DISABLED_STOPS',
              'TAUNT_STOPS',
              'SEAL_STOPS',
              'NO_PP_LEFT',
              'SPITED',
            ] as const
          ).map((key) => ({ type: 'message' as const, side, key, move: 'growl', amount: 4 })),
          { type: 'damage', side, amount: 4, hp: 28, source: 'LEECH_SEED' },
          { type: 'heal', side: other, amount: 4, hp: 32, source: 'LEECH_SEED' },
          { type: 'damage', side, amount: 8, hp: 20, source: 'CURSE' },
          { type: 'damage', side, amount: 5, hp: 15, source: 'SACRIFICE' },
          { type: 'damage', side, amount: 1, hp: 14, source: 'DESTINY_BOND' },
          { type: 'statusApplied', side, status: 'SLEEP', yawned: true },
          { type: 'message', side, key: 'PERISH_COUNT', amount: 2 },
          { type: 'message', side: other, key: 'PERISH_COUNT', amount: 2 },
          { type: 'message', side, key: 'PERISH_COUNT', amount: 1 },
          { type: 'message', side: other, key: 'PERISH_COUNT', amount: 3 },
          { type: 'damage', side, amount: 1, hp: 13, source: 'PERISH_SONG' },
        ];
      }),
    );

    expect(messages).toMatchSnapshot();
    expect(status).not.toHaveBeenCalled();
    expect(hit).not.toHaveBeenCalled();
  });

  it('tells what the moves of the time and what they leave do, with its chip while it is there', async () => {
    const { turn, messages, director } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    const log = (id: string, { attackerIsRival }: { attackerIsRival: boolean }) => {
      messages.push(`[${id} ${attackerIsRival ? 'rival' : 'player'}]`);
      return Promise.resolve(true);
    };
    vi.spyOn(animations, 'playEffect').mockImplementation(log);
    vi.spyOn(animations, 'playOwn').mockImplementation(log);
    const lasting: string[] = [];
    const set = director.shown.set.bind(director.shown);
    vi.spyOn(director.shown, 'set').mockImplementation((battle) => {
      set(battle);
      lasting.push((battle!.player.members[0].lasting ?? []).map(({ id }) => id).join());
    });

    await turn(
      (['PLAYER', 'RIVAL'] as const).flatMap((side): BattleEvent[] => [
        ...(
          [
            'BIDING',
            'HEATING_BEAK',
            'SETTING_TRAP',
            'TRAP_UNSPRUNG',
            'DOOM_DESIRE_USED',
            'DOOM_DESIRE_HIT',
            'GUARD_BROKEN',
            'STATS_STOLEN',
            'NEITHER_LEAVES',
            'ION_DELUGE',
            'ELECTRICITY_SPENT',
            'SALTED',
            'SYRUPED',
            'SYRUP_SLOWS',
            'SILENCED',
            'HEAL_BLOCKED',
            'HEAL_BLOCK_ENDED',
          ] as const
        ).map((key) => ({ type: 'message' as const, side, key })),
        { type: 'message', side, key: 'SILENCE_STOPS', move: 'growl' },
        { type: 'message', side, key: 'HEAL_BLOCK_STOPS', move: 'growl' },
        { type: 'damage', side, amount: 4, hp: 20, source: 'SALT_CURE' },
      ]),
    );

    expect(messages).toMatchSnapshot();
    expect([...new Set(lasting)]).toEqual([
      '',
      'SALT_CURE',
      'SALT_CURE,SYRUP_BOMB',
      'SALT_CURE,SYRUP_BOMB,THROAT_CHOP',
      'SALT_CURE,SYRUP_BOMB,THROAT_CHOP,HEAL_BLOCK',
    ]);
    // The server is what counts at the end
    expect(director.shown()!.player.members[0].lasting).toBeUndefined();
  });

  it('tells what the status moves do, with its chip, its types and its PP while it is there', async () => {
    const { turn, messages, director } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    const log = (id: string, { attackerIsRival }: { attackerIsRival: boolean }) => {
      messages.push(`[${id} ${attackerIsRival ? 'rival' : 'player'}]`);
      return Promise.resolve(true);
    };
    vi.spyOn(animations, 'playEffect').mockImplementation(log);
    vi.spyOn(animations, 'playOwn').mockImplementation(log);
    const lasting: string[] = [];
    const types: string[] = [];
    const pps: number[] = [];
    const set = director.shown.set.bind(director.shown);
    vi.spyOn(director.shown, 'set').mockImplementation((battle) => {
      set(battle);
      const [own] = battle!.player.members;
      lasting.push((own.lasting ?? []).map(({ id, turns }) => id + (turns ?? '')).join());
      types.push(own.types.join());
      pps.push(own.moves[1].pp);
    });

    const say = (...keys: MessageKey[]): BattleEvent[] =>
      keys.map((key) => ({ type: 'message', side: 'PLAYER', key }));
    await turn([
      ...say('WEIGHT_LOST', 'STATS_SWAPPED', 'GUARD_SPLIT', 'POWER_SPLIT', 'SPEED_SWAPPED'),
      ...say('PAIN_SPLIT'),
      { type: 'damage', side: 'PLAYER', amount: 4, hp: 20, source: 'PAIN_SPLIT' },
      { type: 'heal', side: 'RIVAL', amount: 4, hp: 32 },
      ...say('ATTACK_AND_DEFENSE_SWAPPED', 'ATTACK_AND_DEFENSE_SWAPPED', 'NO_RETREAT', 'TIDIED_UP'),
      ...say('STATS_INVERTED', 'HEAL_BELL', 'ABILITIES_SWAPPED'),
      { type: 'message', side: 'PLAYER', key: 'TYPE_ADDED', pokemonType: 'ghost' },
      { type: 'message', side: 'PLAYER', key: 'ABILITY_CHANGED', ability: 'simple' },
      ...say('ELECTRIFIED', 'IDENTIFIED', 'EYED', 'GRUDGE_READY', 'OCTOLOCKED'),
      ...say('OCTOLOCK_SQUEEZES', 'POWDERED', 'POWDER_EXPLODED'),
      { type: 'damage', side: 'PLAYER', amount: 4, hp: 16, source: 'POWDER' },
      { type: 'message', side: 'PLAYER', key: 'HEAL_BLOCKED', amount: 5 },
      ...say('TARRED', 'LIFTED', 'LIFT_ENDED', 'TORMENTED', 'INFATUATED', 'LOCKED_ON'),
      { type: 'message', side: 'PLAYER', key: 'GRUDGED', move: 'growl' },
      { type: 'statusApplied', side: 'PLAYER', status: 'SLEEP' },
      ...say('NIGHTMARE_STARTED'),
      { type: 'damage', side: 'PLAYER', amount: 4, hp: 12, source: 'NIGHTMARE' },
      { type: 'statusCured', side: 'PLAYER', status: 'SLEEP' },
      // What was tied to the one in front goes with it
      { type: 'switch', side: 'RIVAL', from: 0, to: 0 },
    ]);

    expect(messages).toMatchSnapshot();
    expect([...new Set(lasting)]).toMatchSnapshot();
    expect(types).toContain('fire,ghost');
    expect(pps).toContain(0);
  });

  it('does not show a fire that blows up on who was going to use it', async () => {
    const { turn, messages } = await started();
    const move = vi.spyOn(TestBed.inject(BattleAnimationsService), 'playMove');
    move.mockClear();
    await turn([
      { type: 'move', side: 'PLAYER', move: 'ember' },
      { type: 'message', side: 'PLAYER', key: 'POWDER_EXPLODED' },
      { type: 'damage', side: 'PLAYER', amount: 4, hp: 16, source: 'POWDER' },
    ]);
    expect(move).not.toHaveBeenCalled();
    expect(messages.join()).toContain('exploded');
  });

  it('tells what moves do to their own user, copy or knock out, each with its effect', async () => {
    const { turn, messages, director } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    const log = (id: string, { attackerIsRival }: { attackerIsRival: boolean }) => {
      messages.push(`[${id} ${attackerIsRival ? 'rival' : 'player'}]`);
      return Promise.resolve(true);
    };
    vi.spyOn(animations, 'playEffect').mockImplementation(log);
    vi.spyOn(animations, 'playOwn').mockImplementation(async () => false);
    vi.spyOn(animations, 'playMove').mockImplementation(log);
    const stages: unknown[] = [];
    const set = director.shown.set.bind(director.shown);
    director.shown.set = (battle) => {
      set(battle);
      stages.push(battle!.player.members[0].stages);
    };

    await turn(
      (['PLAYER', 'RIVAL'] as const).flatMap((side): BattleEvent[] => {
        const other = side === 'PLAYER' ? 'RIVAL' : 'PLAYER';
        return [
          ...(
            [
              'OHKO',
              'AQUA_RING',
              'INGRAINED',
              'ROOTED',
              'ANCHORED',
              'MAGNET_RISE',
              'MAGNET_RISE_ENDED',
              'GROUNDED',
              'PUMPED',
              'CONCENTRATING',
              'LOCKED_ON',
              'AROMATHERAPY',
              'STOCKPILE_ENDED',
              'WISH_GRANTED',
              'BELLY_DRUM',
              'STATS_COPIED',
              'GUARD_SWAPPED',
              'POWER_SWAPPED',
              'TYPE_COPIED',
              'ALL_OUT',
              'RAGING',
              'BURNT_OUT',
            ] as const
          ).map((key) => ({ type: 'message' as const, side, key })),
          { type: 'message', side, key: 'TYPE_CHANGED', pokemonType: 'water' },
          { type: 'message', side, key: 'MAGNITUDE', amount: 7 },
          { type: 'message', side, key: 'ABILITY_COPIED', ability: 'static' },
          { type: 'message', side, key: 'MIMICKED', move: 'growl' },
          { type: 'heal', side, amount: 2, hp: 20, source: 'AQUA_RING' },
          { type: 'heal', side, amount: 2, hp: 22, source: 'INGRAIN' },
          { type: 'stages', side, stages: { ATTACK: 3 } },
          // Smack Down already shows how it falls
          { type: 'move', side, move: 'smack-down' },
          { type: 'message', side: other, key: 'GROUNDED' },
        ];
      }),
    );

    expect(messages).toMatchSnapshot();
    expect(stages).toContainEqual({ ATTACK: 3 });
  });

  it('shows the move another one has called after it, without taking any of its PP', async () => {
    const { turn, messages, director } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    const played: string[] = [];
    vi.spyOn(animations, 'playMove').mockImplementation(async (id) => {
      played.push(id);
      return false;
    });
    const pp: number[] = [];
    const set = director.shown.set.bind(director.shown);
    const slot = battleOf().player.members[0].moves[0];
    director.shown.set = (battle) => {
      set(battle);
      pp.push(battle!.player.members[0].moves[0].pp);
    };
    await turn([
      { type: 'move', side: 'PLAYER', move: 'sleep-talk' },
      { type: 'move', side: 'PLAYER', move: slot.id, called: true },
      { type: 'damage', side: 'RIVAL', amount: 4, hp: 10, source: 'MOVE' },
    ]);
    expect(played).toEqual(['sleep-talk', slot.id]);
    expect(messages.filter((text) => text.includes(' used '))).toHaveLength(2);
    expect(new Set(pp)).toEqual(new Set([slot.pp]));
  });

  it('keeps the blocked moves in sight, also after a reload, and shows a card over the message', async () => {
    const blocked = battleOf({ version: 2 });
    blocked.player.members[0].moves[1] = {
      ...moveOf('growl', 40),
      disabled: true,
      block: { reason: 'DISABLED', turns: 3 },
    };
    sessionStorage.setItem(ONGOING_KEY, JSON.stringify({ mode: 'story', gained: 0 }));
    const { fixture, element, director, http } = await setup();
    http.expectOne(`${BATTLES_URL}/current?mode=story`).flush(blocked);
    answerNames(http);
    await play(fixture, director);
    director.openMoves();
    await settle(fixture);

    const box = () => element.querySelector('[data-message]')!.textContent;
    expect(box()).toContain('Growl is disabled for 3 turns.');
    const growl = element.querySelector<HTMLButtonElement>('[data-move="growl"]')!;
    expect(growl.textContent).toContain('Disabled');
    growl.click();
    http.expectNone(`${BATTLES_URL}/7/turn`);

    const over = new MouseEvent('pointermove');
    Object.defineProperty(over, 'pointerType', { value: 'mouse' });
    growl.dispatchEvent(over);
    await settle(fixture);
    expect(director.viewed()).toBe('growl');
    expect(box()).toContain('Accuracy');
    growl.dispatchEvent(new MouseEvent('pointerleave'));
    element.querySelector<HTMLElement>('[data-back]')!.click();
    await settle(fixture);
    expect(director.menu()).toBe('main');
    expect(box()).not.toContain('disabled');
  });

  it('shows each ability with its banner, and what it causes only once', async () => {
    const { turn, director } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    const seen: string[] = [];
    const who = (rival: boolean) => (rival ? 'rival' : 'player');
    vi.spyOn(animations, 'playAbility').mockImplementation(async (id, stage, _signal, links) => {
      seen.push(
        `ability ${id} ${who(stage.attackerIsRival)}, ${director.banners().length} banners`,
      );
      links?.over?.();
      seen.push(`weather ${JSON.stringify(director.weather())}`);
      return id !== 'speed-boost';
    });
    vi.spyOn(animations, 'playEffect').mockImplementation(async (id, stage) => {
      seen.push(`${id} ${who(stage.attackerIsRival)}`);
      return true;
    });
    vi.spyOn(animations, 'playStatus').mockImplementation(async (id, stage) => {
      seen.push(`${id} ${who(stage.attackerIsRival)}`);
      return true;
    });
    const hit = vi.spyOn(animations, 'hit');
    const on = (side: 'PLAYER' | 'RIVAL', ability: string): BattleEvent => ({
      type: 'ability',
      side,
      pokemonId: 4,
      ability,
    });

    await turn([
      on('RIVAL', 'drought'),
      { type: 'weather', phase: 'start', id: 'sun', turns: 5 },
      on('RIVAL', 'intimidate'),
      { type: 'statChange', side: 'PLAYER', stat: 'ATTACK', change: -1, stage: -1 },
      on('RIVAL', 'intimidate'),
      { type: 'statChange', side: 'PLAYER', stat: 'ATTACK', change: 0, stage: -6 },
      on('RIVAL', 'static'),
      { type: 'statusApplied', side: 'PLAYER', status: 'PARALYSIS' },
      on('RIVAL', 'synchronize'),
      { type: 'statusApplied', side: 'PLAYER', status: 'BURN' },
      on('PLAYER', 'water-absorb'),
      { type: 'heal', side: 'PLAYER', amount: 5, hp: 36 },
      on('PLAYER', 'shed-skin'),
      { type: 'statusCured', side: 'PLAYER', status: 'BURN' },
      on('PLAYER', 'weak-armor'),
      { type: 'statChange', side: 'PLAYER', stat: 'DEFENSE', change: -1, stage: -1 },
      { type: 'statChange', side: 'PLAYER', stat: 'SPEED', change: 2, stage: 2 },
      on('PLAYER', 'torrent'),
      { type: 'boost', side: 'PLAYER', moveType: 'water' },
      on('PLAYER', 'cute-charm'),
      { type: 'message', side: 'RIVAL', key: 'INFATUATED' },
      on('PLAYER', 'liquid-ooze'),
      { type: 'damage', side: 'RIVAL', amount: 2, hp: 10, source: 'ABILITY' },
      // It is not seen drinking when the sun hurts it
      on('PLAYER', 'dry-skin'),
      { type: 'damage', side: 'PLAYER', amount: 2, hp: 30, source: 'ABILITY' },
      // One with no animation is told as before
      on('PLAYER', 'speed-boost'),
      { type: 'statChange', side: 'PLAYER', stat: 'SPEED', change: 1, stage: 3 },
    ]);

    expect(seen.filter((it) => !it.startsWith('weather'))).toMatchSnapshot();
    // It takes the place of that of the animation, already there
    expect(seen[1]).toBe('weather {"id":"sun","turns":5}');
    expect(hit).toHaveBeenCalledTimes(1);
  });

  /** What is seen of the items, in order: banners, animations, moves and what is held */
  async function withItems(calm = true) {
    const battle = battleOf();
    battle.player.members[0] = memberOf({ heldItem: 'fire-gem' });
    const screen = await started({ calm }, battle);
    const animations = TestBed.inject(BattleAnimationsService);
    const { director } = screen;
    const seen: string[] = [];
    const held = (side: 'player' | 'rival') => {
      const { active, members } = director.shown()![side];
      return members[active].heldItem ?? 'nothing';
    };
    vi.spyOn(animations, 'playItem').mockImplementation(
      async (part, sound, stage, _signal, type) => {
        seen.push(`${part} ${sound} ${type} ${stage.attackerIsRival ? 'rival' : 'player'}`);
        // It may be gone when it bursts, as here no time goes by
        if (part !== 'break') {
          const { holder, name } = director.itemBanner()!;
          seen.push(`banner ${holder}: ${name}, with ${director.banners().length} abilities`);
        }
        seen.push(
          `${director.actingItem()?.side} ${director.actingItem()?.state}, ${held('player')} and ${held('rival')}`,
        );
        return true;
      },
    );
    vi.spyOn(animations, 'playMove').mockImplementation(async (move) => {
      seen.push(`move ${move}, ${held('player')} and ${held('rival')}`);
      return false;
    });
    return { ...screen, seen, held, animations };
  }

  const GEM: BattleEvent = {
    type: 'item',
    side: 'PLAYER',
    pokemonId: 4,
    item: 'fire-gem',
    spent: true,
  };
  const BERRY: BattleEvent = {
    type: 'item',
    side: 'RIVAL',
    pokemonId: 19,
    item: 'occa-berry',
    spent: true,
  };

  it('shows a gem before the move it powers up and a berry before the damage it halves', async () => {
    const { turn, seen, held, messages } = await withItems();
    expect(held('player')).toBe('fire-gem');

    await turn([
      { type: 'move', side: 'PLAYER', move: 'ember' },
      GEM,
      BERRY,
      { type: 'damage', side: 'RIVAL', amount: 6, hp: 26, source: 'MOVE' },
      { type: 'effectiveness', side: 'RIVAL', multiplier: 2 },
    ]);

    expect(seen).toEqual([
      'boost itemUse fire player',
      'banner #4: Fire Gem, with 0 abilities',
      'PLAYER on, fire-gem and nothing',
      'break itemBreak fire player',
      'PLAYER gone, fire-gem and nothing',
      'move ember, nothing and nothing',
      'protect berryBite undefined rival',
      'banner #19: Occa Berry, with 0 abilities',
      'RIVAL on, nothing and occa-berry',
    ]);
    expect(messages).toEqual(
      expect.arrayContaining([
        'The Fire Gem strengthened EMBER!',
        'The Occa Berry weakened the damage to #19!',
      ]),
    );
    expect(held('rival')).toBe('nothing');
  });

  it('announces an ability and an item one after the other, never at once', async () => {
    const { turn, director } = await withItems(false);
    const both: boolean[] = [];
    const watch = () => both.push(!!director.itemBanner() && director.banners().length > 0);
    const update = director.banners.update.bind(director.banners);
    director.banners.update = (change) => {
      update(change);
      watch();
    };
    const set = director.itemBanner.set.bind(director.itemBanner);
    director.itemBanner.set = (banner) => {
      set(banner);
      watch();
    };
    const ability: BattleEvent = {
      type: 'ability',
      side: 'PLAYER',
      pokemonId: 4,
      ability: 'blaze',
    };

    await turn([ability, GEM, ability, BERRY, GEM]);

    expect(both.length).toBeGreaterThanOrEqual(8);
    expect(both).not.toContain(true);
  });

  it('keeps in sight an item of the rival that is not spent, with a plain message', async () => {
    const { turn, held, messages, seen } = await withItems();
    const after = battleOf({ version: 2 });
    after.rival.members[0] = { ...after.rival.members[0], heldItem: 'leftovers' };

    await turn([{ ...BERRY, item: 'leftovers', spent: false }], after);

    expect(seen).toEqual([]);
    expect(messages).toContain('#19 used its Leftovers!');
    expect(held('rival')).toBe('leftovers');
  });

  it('only hears the items when their animations do not arrive', async () => {
    const { turn, animations, held } = await withItems();
    vi.spyOn(animations, 'playItem').mockResolvedValue(false);
    const sound = vi.spyOn(animations, 'soundItem');

    await turn([
      { type: 'move', side: 'PLAYER', move: 'ember' },
      GEM,
      { type: 'miss', side: 'PLAYER' },
    ]);

    expect(sound.mock.calls).toEqual([['itemUse'], ['itemBreak']]);
    expect(held('player')).toBe('nothing');
  });

  it('tells what a berry gives, or the stat it raises, along with the berry', async () => {
    const { turn, director, messages, held, seen, animations } = await withItems();
    const eats = (item: string): BattleEvent => ({ ...GEM, item }) as BattleEvent;
    const after = battleOf({ version: 2 });

    await turn(
      [
        { type: 'damage', side: 'PLAYER', amount: 21, hp: 20, source: 'MOVE' },
        eats('sitrus-berry'),
        { type: 'heal', side: 'PLAYER', amount: 10, hp: 30 },
        eats('salac-berry'),
        { type: 'statChange', side: 'PLAYER', stat: 'SPEED', change: 1, stage: 1 },
        eats('starf-berry'),
        { type: 'statChange', side: 'PLAYER', stat: 'ATTACK', change: 2, stage: 2 },
        eats('cheri-berry'),
        { type: 'statusCured', side: 'PLAYER', status: 'PARALYSIS' },
        eats('lansat-berry'),
        { type: 'message', side: 'PLAYER', key: 'PUMPED' },
        eats('jaboca-berry'),
        { type: 'damage', side: 'RIVAL', amount: 4, hp: 28, source: 'ITEM' },
      ],
      after,
    );

    const parts = vi.mocked(animations.playItem).mock.calls.map((call) => [call[0], call[5]]);
    expect(parts).toEqual([
      ['heal', 'healing'],
      ['raise', 'statRise'],
      ['raise', 'statRiseHigh'],
      ['heal', 'statusHealed'],
      ['raise', 'statRise'],
    ]);
    expect(seen[0]).toBe('heal berryBite undefined player');
    expect(messages).toEqual(
      expect.arrayContaining([
        '#4 restored HP thanks to its Sitrus Berry!',
        '#4 ate its Salac Berry and its Speed rose!',
        '#4 ate its Starf Berry and its Attack rose sharply!',
        '#4 ate its Cheri Berry!',
        '#4 was cured of paralysis!',
        '#4 ate its Jaboca Berry!',
        '#19 was hurt by #4’s item!',
      ]),
    );
    expect(messages).not.toContain('#4 regained health!');
    expect(director.heal()).toBeNull();
    expect(held('player')).toBe('nothing');
  });

  it('shows what raises stats and what forces changes, with the stats of each one', async () => {
    const { turn, messages, held, animations } = await withItems();
    const goesOff = (item: string, side: 'PLAYER' | 'RIVAL' = 'PLAYER') =>
      ({ ...GEM, item, spent: true, side }) as BattleEvent;
    const raises = (stat: 'ATTACK' | 'SPEED' | 'DEFENSE', change: number): BattleEvent => ({
      type: 'statChange',
      side: 'PLAYER',
      stat,
      change,
      stage: change,
    });

    await turn([
      goesOff('cell-battery'),
      raises('ATTACK', 1),
      goesOff('blunder-policy'),
      raises('SPEED', 2),
      goesOff('electric-seed'),
      raises('DEFENSE', 1),
      goesOff('mirror-herb'),
      raises('ATTACK', 1),
      { ...goesOff('full-incense'), spent: false } as BattleEvent,
      goesOff('red-card'),
    ]);

    const parts = vi.mocked(animations.playItem).mock.calls.map((call) => [call[0], call[5]]);
    expect(parts).toEqual([
      ['raise', 'statRise'],
      ['raise', 'statRiseHigh'],
      ['raise', 'statRise'],
      ['raise', 'statRise'],
    ]);
    expect(messages).toEqual(
      expect.arrayContaining([
        '#4 used its Cell Battery!',
        '#4 used its Blunder Policy!',
        '#4 used its Electric Seed!',
        '#4 copied #19’s stat boosts with its Mirror Herb!',
        '#4 moves later because of its Full Incense!',
        '#4 held up its Red Card against #19!',
      ]),
    );
    expect(held('player')).toBe('nothing');
  });

  it('shows each support item in its own way, and hides what is not told of it', async () => {
    const { turn, messages, held, seen, animations } = await withItems();
    const goesOff = (item: string, spent = false, side: 'PLAYER' | 'RIVAL' = 'PLAYER') =>
      ({ ...GEM, item, spent, side }) as BattleEvent;
    const heal = vi.spyOn(animations, 'playEffect');

    await turn([
      goesOff('quick-claw'),
      goesOff('lagging-tail'),
      goesOff('air-balloon'),
      goesOff('air-balloon', true),
      goesOff('focus-band'),
      goesOff('safety-goggles'),
      goesOff('clear-amulet'),
      goesOff('ability-shield'),
      goesOff('power-herb', true),
      goesOff('white-herb', true),
      { type: 'stages', side: 'PLAYER', stages: { SPEED: 1 } },
      goesOff('mental-herb', true),
      { type: 'heal', side: 'PLAYER', amount: 1, hp: 40 },
      goesOff('flame-orb'),
      { type: 'statusApplied', side: 'PLAYER', status: 'BURN' },
      goesOff('sticky-barb'),
      { type: 'damage', side: 'PLAYER', amount: 5, hp: 35, source: 'OWN_ITEM' },
      goesOff('berry-juice', true),
      { type: 'heal', side: 'PLAYER', amount: 5, hp: 40 },
    ]);

    const parts = vi.mocked(animations.playItem).mock.calls.map((call) => [call[0], call[5]]);
    expect(parts).toEqual([
      ['raise', 'statRise'],
      ['protect', undefined],
      ['break', undefined],
      ['protect', undefined],
      ['protect', undefined],
      ['protect', undefined],
      ['protect', undefined],
      ['boost', undefined],
      ['raise', 'statRise'],
      ['heal', 'statusHealed'],
      ['heal', 'healing'],
    ]);
    expect(seen).toContain('PLAYER gone, air-balloon and nothing');
    // That heal is not of the herb, so it is seen by itself
    expect(heal.mock.calls.filter(([effect]) => effect === 'hp:heal')).toHaveLength(1);
    expect(messages.filter((it) => it.includes('#4'))).toMatchSnapshot();
    expect(held('player')).toBe('nothing');
  });

  it('tells what the rare items do, and only bursts the Focus Sash', async () => {
    const { turn, messages, seen, animations } = await withItems();
    const goesOff = (item: string, spent = false) =>
      ({ ...GEM, item, spent, side: 'PLAYER' }) as BattleEvent;

    await turn([
      goesOff('focus-sash', true),
      goesOff('life-orb'),
      { type: 'damage', side: 'PLAYER', amount: 4, hp: 36, source: 'OWN_ITEM' },
      goesOff('leftovers'),
      { type: 'heal', side: 'PLAYER', amount: 2, hp: 38 },
      goesOff('black-sludge'),
      { type: 'heal', side: 'PLAYER', amount: 2, hp: 40 },
      goesOff('black-sludge'),
      { type: 'damage', side: 'PLAYER', amount: 5, hp: 35, source: 'OWN_ITEM' },
      goesOff('rocky-helmet'),
      { type: 'damage', side: 'RIVAL', amount: 5, hp: 35, source: 'ITEM' },
      goesOff('weakness-policy', true),
      { type: 'statChange', side: 'PLAYER', stat: 'ATTACK', change: 2, stage: 2 },
      { type: 'statChange', side: 'PLAYER', stat: 'SPECIAL_ATTACK', change: 2, stage: 2 },
    ]);

    const parts = vi.mocked(animations.playItem).mock.calls.map((call) => [call[0], call[5]]);
    expect(parts).toEqual([
      ['protect', undefined],
      ['break', undefined],
      ['heal', 'healing'],
      ['heal', 'healing'],
      ['raise', 'statRiseHigh'],
    ]);
    expect(seen).toContain('PLAYER gone, focus-sash and nothing');
    expect(messages.filter((it) => it.includes('#'))).toMatchSnapshot();
  });

  it('moves a Sticky Barb to whoever touched its holder', async () => {
    const { turn, director, messages, held } = await withItems();
    const both: string[] = [];
    const set = director.actingItem.set.bind(director.actingItem);
    vi.spyOn(director.actingItem, 'set').mockImplementation((state) => {
      set(state);
      both.push(`${held('player')} and ${held('rival')}`);
    });
    const after = battleOf({ version: 2 });
    after.rival.members[0] = { ...after.rival.members[0], heldItem: 'sticky-barb' };

    await turn(
      [
        { ...BERRY, item: 'sticky-barb', spent: false },
        { type: 'message', side: 'RIVAL', key: 'BARB_STUCK' },
      ],
      after,
    );

    expect(both).toContain('nothing and sticky-barb');
    expect(messages.filter((it) => it.includes('Sticky Barb'))).toEqual([
      '#4’s Sticky Barb stuck to #19!',
    ]);
    expect(held('player')).toBe('nothing');
  });

  it('keeps an item spent on the way in until it is told', async () => {
    const battle = battleOf({
      events: [
        { type: 'statChange', side: 'PLAYER', stat: 'ATTACK', change: -1, stage: -1 },
        { ...GEM, item: 'white-herb' },
        { type: 'stages', side: 'PLAYER', stages: {} },
      ],
    });
    battle.player.members[0] = memberOf({ spentItem: 'white-herb' });
    const animations = vi.spyOn(BattleAnimationsService.prototype, 'playItem');
    const { director } = await started({ calm: true }, battle);

    expect(animations.mock.calls.map(([part]) => part)).toEqual(['raise']);
    const [own] = director.shown()!.player.members;
    expect([own.heldItem ?? null, own.spentItem, own.stages ?? {}]).toEqual([
      null,
      'white-herb',
      {},
    ]);
  });

  it('keeps the types and the PP up to date while the turn is told', async () => {
    const { turn, director } = await started();
    const types: string[] = [];
    let pp = 0;
    const set = director.shown.set.bind(director.shown);
    vi.spyOn(director.shown, 'set').mockImplementation((battle) => {
      set(battle);
      const [own] = battle!.player.members;
      types.push(own.types.join());
      pp = Math.max(pp, own.moves[3].pp);
    });
    await turn([
      // Its only type goes out, and nothing is shown for it
      { type: 'message', side: 'PLAYER', key: 'BURNT_OUT' },
      { type: 'message', side: 'PLAYER', key: 'SOAKED' },
      { type: 'message', side: 'PLAYER', key: 'TYPE_CHANGED', pokemonType: 'ice' },
      { type: 'message', side: 'PLAYER', key: 'TYPE_COPIED' },
      { type: 'message', side: 'PLAYER', key: 'PP_RESTORED', move: 'smokescreen', amount: 10 },
    ]);
    expect([...new Set(types)]).toEqual(
      expect.arrayContaining(['fire', '', 'water', 'ice', 'normal']),
    );
    expect(pp).toBe(10);
    // The server is what counts at the end
    expect(director.shown()!.player.members[0].types).toEqual(['fire']);
  });

  it('shows the changes of stats from the menu or a box of HP, only while the player chooses', async () => {
    const { click, element, director } = await started();
    const panel = () => element.querySelector('[data-stats-panel]');
    await click('[data-stats]');
    expect(director.panel()).toBe('PLAYER');
    await click('[data-segment="RIVAL"]');
    expect(director.panel()).toBe('RIVAL');
    await click('[data-stats-panel] [data-close]');
    expect(panel()).toBeNull();
    await click('[data-bt="foebox"] [data-hp-stats]');
    expect(director.panel()).toBe('RIVAL');
    director.waitForFriend();
    expect(director.panel()).toBeNull();
    director.openStats('PLAYER');
    expect(director.panel()).toBeNull();
  });

  const movedTo = (fate: ItemFate, side: SideId, item: string, emptied?: SideId): BattleEvent => ({
    type: 'itemMoved',
    side,
    pokemonId: 4,
    item,
    fate,
    emptied,
  });

  it('does not show again the item that Pickpocket is seen taking', async () => {
    const { turn, messages, seen, animations } = await withItems(false);
    const plays = vi.spyOn(animations, 'playAbility').mockResolvedValue(true);

    await turn([
      { type: 'ability', side: 'PLAYER', pokemonId: 4, ability: 'pickpocket' },
      movedTo('STOLEN', 'PLAYER', 'leftovers', 'RIVAL'),
    ]);

    expect(plays.mock.calls.map(([ability]) => ability)).toEqual(['pickpocket']);
    expect(seen).toEqual([]);
    expect(messages).toContain('#4 stole #19’s Leftovers!');
  });

  it.each<[ItemFate, SideId, SideId | undefined, string, string, string]>([
    ['REMOVED', 'RIVAL', 'RIVAL', '#19 lost its Leftovers!', 'fire-gem', 'nothing'],
    ['BURNED', 'RIVAL', 'RIVAL', '#19’s Leftovers was burned up!', 'fire-gem', 'nothing'],
    ['CORRODED', 'RIVAL', 'RIVAL', '#19’s Leftovers melted away!', 'fire-gem', 'nothing'],
    ['THROWN', 'PLAYER', 'PLAYER', '#4 flung its Leftovers!', 'nothing', 'nothing'],
    ['OFFERED', 'PLAYER', 'PLAYER', '#4 draws power from its Leftovers!', 'nothing', 'nothing'],
    ['REVEALED', 'RIVAL', undefined, '#19 is holding an item: Leftovers.', 'fire-gem', 'leftovers'],
    ['EATEN', 'PLAYER', 'RIVAL', '#4 ate #19’s Leftovers!', 'fire-gem', 'nothing'],
    ['STOLEN', 'PLAYER', 'RIVAL', '#4 stole #19’s Leftovers!', 'leftovers', 'nothing'],
    [
      'SWAPPED',
      'RIVAL',
      'PLAYER',
      '#19 got an item in the swap: Leftovers!',
      'nothing',
      'leftovers',
    ],
    ['GIVEN', 'RIVAL', 'PLAYER', '#19 received #4’s Leftovers!', 'nothing', 'leftovers'],
    ['RECYCLED', 'PLAYER', undefined, '#4 got its item back: Leftovers!', 'leftovers', 'nothing'],
    ['HARVESTED', 'RIVAL', undefined, '#19 harvested its Leftovers!', 'fire-gem', 'leftovers'],
    ['PICKED_UP', 'RIVAL', undefined, '#19 picked up an item: Leftovers!', 'fire-gem', 'leftovers'],
  ])('tells an item %s of %s', async (fate, side, emptied, told, mine, theirs) => {
    const { turn, messages, held, seen } = await withItems(false);
    const after: string[] = [];

    await turn([
      movedTo(fate, side, 'leftovers', emptied),
      { type: 'move', side: 'PLAYER', move: 'ember' },
    ]);

    after.push(...seen.filter((it) => it.startsWith('move')));
    expect(messages).toContain(told);
    expect(seen.filter((it) => it.startsWith('banner')).length).toBeLessThanOrEqual(1);
    expect(after).toEqual([`move ember, ${mine} and ${theirs}`]);
    expect(held('player')).toBeDefined();
  });

  it('shows both items change hands, and what is thrown before it hits', async () => {
    const { turn, messages, seen } = await withItems(false);

    await turn([
      { type: 'move', side: 'PLAYER', move: 'trick' },
      movedTo('SWAPPED', 'PLAYER', 'leftovers'),
      movedTo('SWAPPED', 'RIVAL', 'iron-ball'),
      { type: 'move', side: 'RIVAL', move: 'fling' },
      movedTo('THROWN', 'RIVAL', 'iron-ball', 'RIVAL'),
      { type: 'damage', side: 'PLAYER', amount: 6, hp: 26, source: 'MOVE' },
    ]);

    expect(messages).toContain('#4 got an item in the swap: Leftovers!');
    expect(messages).toContain('#19 got an item in the swap: Iron Ball!');
    expect(seen.filter((it) => it.startsWith('move'))).toEqual([
      'move trick, fire-gem and nothing',
      'move fling, leftovers and nothing',
    ]);
  });

  it('tells in the result what was taken from a wild one, or what it paid', async () => {
    const { element, http, click, fixture, director } = await started();
    await click('[data-fight]');
    await click('[data-move="scratch"]');
    http.expectOne(`${BATTLES_URL}/7/turn`).flush({
      ...turnOf([], battleOf({ version: 2, phase: 'ENDED', outcome: 'WON' })),
      wallet: { pokedollars: 14, shinyTokens: 0 },
      berries: [{ index: 1, berry: 'sitrus-berry', left: 0, holds: false }],
      items: [
        { index: 1, itemId: 'leftovers' },
        { index: 0, itemId: 'choice-band', money: 10000 },
      ],
    });
    await play(fixture, director);
    const lines = [...element.querySelectorAll('[data-berries] li')].map((it) =>
      it.textContent!.trim(),
    );
    expect(lines).toEqual([
      '#25’s Sitrus Berry: you have none left.',
      'Leftovers, taken by #25: it goes to your Bag.',
      'Choice Band, taken by #4: repeated, +₽10,000.',
    ]);
  });

  it.each([
    [2, true, '2 left, and it holds another.'],
    [1, true, '1 left, and it holds another.'],
    [0, true, 'it holds the last one.'],
    [2, false, '2 left.'],
    [1, false, '1 left.'],
    [0, false, 'you have none left.'],
  ])('tells in the result a berry with %i left, held %s', async (left, holds, told) => {
    const { element, http, click, fixture, director } = await started();
    await click('[data-fight]');
    await click('[data-move="scratch"]');
    http.expectOne(`${BATTLES_URL}/7/turn`).flush({
      ...turnOf([], battleOf({ version: 2, phase: 'ENDED', outcome: 'WON' })),
      wallet: { pokedollars: 14, shinyTokens: 0 },
      berries: [{ index: 1, berry: 'sitrus-berry', left, holds }],
    });
    await play(fixture, director);
    expect(element.querySelector('[data-berries]')!.textContent!.trim()).toBe(
      `#25’s Sitrus Berry: ${told}`,
    );
  });

  /** A battle won at very hard, which leaves that */
  async function wonAtVeryHard(rare: BattleRare) {
    const screen = await started();
    await screen.click('[data-fight]');
    await screen.click('[data-move="scratch"]');
    screen.http.expectOne(`${BATTLES_URL}/7/turn`).flush({
      ...turnOf([], battleOf({ version: 2, phase: 'ENDED', outcome: 'WON', trainer: 'VETERAN' })),
      wallet: { pokedollars: 14, shinyTokens: 0 },
      rare,
    });
    await play(screen.fixture, screen.director);
    await loadHeldItems();
    await settle(screen.fixture);
    const find = (selector: string) => screen.element.querySelector<HTMLElement>(selector);
    return { ...screen, find };
  }

  it('counts the wins at very hard, with no dialog when there is nothing else', async () => {
    const { find } = await wonAtVeryHard({ progress: { wins: 7, of: 10 } });

    expect(find('[data-rare]')!.textContent).toContain('7 / 10 wins');
    expect(find('app-battle-rares')).toBeNull();
  });

  it('shows the rare item won and then the one to choose, which stays until it is saved', async () => {
    const { find, click, http, fixture } = await wonAtVeryHard({
      progress: { wins: 10, of: 10 },
      won: { itemId: 'life-orb' },
      choice: { options: ['leftovers', 'choice-band', 'assault-vest'] },
    });

    expect(find('[data-rare-choice]')).toBeNull();
    expect(snapshotHtml(find('[data-rare-won]')!)).toMatchSnapshot();
    await click('[data-rare-won] [data-ok]');
    expect(find('[data-rare-won]')).toBeNull();
    expect(snapshotHtml(find('[data-rare-choice]')!)).toMatchSnapshot();
    await click('[data-rare-choice] [data-option="leftovers"]');

    await click('[data-choose]');
    const choice = `${BATTLES_URL}/rare/choice`;
    http.expectOne(choice).flush('no', { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    expect(find('[data-rare-note]')!.textContent).toContain('could not be saved');

    await click('[data-choose]');
    http.expectOne(choice).flush({
      itemId: 'leftovers',
      money: null,
      rare: { progress: { wins: 10, of: 10 } },
      wallet: { pokedollars: 14, shinyTokens: 0 },
    });
    await settle(fixture);
    expect(find('app-battle-rares')).toBeNull();
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .map(({ message }) => message),
    ).toEqual(['Leftovers: in your Bag.']);
  });

  it('lets the choice wait for another time', async () => {
    const { find, click, http } = await wonAtVeryHard({
      progress: { wins: 10, of: 10 },
      choice: { options: ['leftovers'] },
    });

    await click('[data-rare-choice] [data-close-x]');

    expect(find('app-battle-rares')).toBeNull();
    http.expectNone(`${BATTLES_URL}/rare/choice`);
  });

  it('pays for a repeated rare item, and leads to the Bag', async () => {
    const { find, click } = await wonAtVeryHard({
      progress: { wins: 3, of: 10 },
      won: { itemId: 'leftovers', money: 10000 },
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    expect(snapshotHtml(find('[data-rare-won]')!)).toMatchSnapshot();
    await click('[data-to-bag]');

    expect(navigate).toHaveBeenCalledWith(['/bag'], { queryParams: { section: 'objects' } });
    expect(find('app-battle-rares')).toBeNull();
  });

  it('goes on, with a sound and what happened, when no animation arrives', async () => {
    const { turn, messages, director } = await started();
    const animations = TestBed.inject(BattleAnimationsService);
    const sound = vi.spyOn(TestBed.inject(SoundService), 'play');
    for (const play of ['playEffect', 'playMove', 'playStatus', 'playAbility'] as const) {
      vi.spyOn(animations, play).mockResolvedValue(false);
    }
    const hit = vi.spyOn(animations, 'hit');

    await turn([
      ...EVERYTHING,
      { type: 'ability', side: 'PLAYER', pokemonId: 4, ability: 'blaze' },
      { type: 'boost', side: 'PLAYER', moveType: 'fire' },
    ]);

    expect(hit.mock.calls.map(([, , power]) => power)).toEqual([2, 2, 1, 1, 1, 1]);
    const heard = sound.mock.calls.map(([effect]) => effect);
    expect(heard.filter((it) => it === 'statdown')).toHaveLength(2);
    expect(heard.filter((it) => it === 'statup').length).toBeGreaterThanOrEqual(3);
    expect(messages.length).toBeGreaterThan(EVERYTHING.length / 2);
    expect(director.menu()).toBe('main');
  });
});
