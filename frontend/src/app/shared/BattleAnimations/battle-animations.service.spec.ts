import { existsSync, readFileSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
import { gsap } from 'gsap';
import { SoundService } from '../../sound/sound.service';
import { battleStage } from '../../testing/battle-stage';
import { fakeCanvas } from '../../testing/fake-canvas';
import { finishAnimations } from '../../testing/game-speed';
import { snapshotHtml } from '../../testing/html';
import catalog from '../../catalog/pokedex-catalog.json';
import { FeedbackService } from '../Feedback/feedback.service';
import { CALM_MOTION, NO_MOTION } from '../reduced-motion';
import {
  BattleAnimationsService,
  ABILITIES_LOADER,
  BattleStatus,
  EFFECTS_LOADER,
  OWN_FIELD_LOADER,
  OWN_SCENE_LOADER,
  showdownId,
} from './battle-animations.service';
import { DESIGN_MOVE_ANIMS } from './design-anims';
import { OWN_FILES } from './own/moves';
import type { Wait } from './own/own-scene';
import { ShowdownScene } from './scene';
import { AnimData, SpriteData } from './scene-types';
import { BattleEffects, BattleOtherAnims, BattleStatusAnims } from './showdown/anims';
import { BattleMoveAnims } from './showdown/moves';

type OwnSceneModule = typeof import('./own/own-scene');

describe('BattleAnimationsService', () => {
  afterEach(() => {
    gsap.globalTimeline.clear();
    document.body.innerHTML = '';
  });

  function setup({
    calm = false,
    still = false,
    loadScene = () => import('./own/own-scene'),
    offline = false,
  }: {
    calm?: boolean;
    still?: boolean;
    loadScene?: () => Promise<OwnSceneModule>;
    /** Without the files of the own effects, nor of the abilities and the weathers */
    offline?: boolean;
  } = {}) {
    const stop = vi.fn();
    const sound = {
      play: vi.fn(),
      playMove: vi.fn(() => stop),
      prepareMoves: vi.fn(),
      playField: vi.fn(),
    };
    const feedback = { vibrate: vi.fn(), sparks: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: SoundService, useValue: sound },
        { provide: FeedbackService, useValue: feedback },
        { provide: OWN_SCENE_LOADER, useValue: loadScene },
        ...(offline
          ? [EFFECTS_LOADER, ABILITIES_LOADER, OWN_FIELD_LOADER].map((provide) => ({
              provide,
              useValue: () => Promise.reject(new Error('offline')),
            }))
          : []),
        { provide: CALM_MOTION, useValue: () => calm },
        { provide: NO_MOTION, useValue: () => still },
      ],
    });
    return { service: TestBed.inject(BattleAnimationsService), sound, stop, feedback };
  }

  it('gives a move the id of Showdown', () => {
    expect(showdownId('sand-attack')).toBe('sandattack');
  });

  it('plays a move with its sound and leaves the scene as it was', async () => {
    const { service, sound } = setup();
    const stage = battleStage();
    vi.spyOn(OWN_FILES.normal, 'load').mockRejectedValue(new Error('offline'));

    await finishAnimations(service.playMove('scratch', stage));
    await finishAnimations(service.playMove('not-a-move', stage));

    expect(sound.play.mock.calls).toEqual([['slash'], ['throw']]);
    expect(stage.root.querySelector('.bt-effects')).toBeNull();
  });

  describe('with an own animation', () => {
    beforeEach(() => fakeCanvas());

    it('plays it instead of that of Showdown, with its sounds at its own speed', async () => {
      const { service, sound } = setup();
      const stage = battleStage();

      const playing = service.playMove('flame-wheel', stage);
      await vi.waitFor(() => expect(stage.root.querySelector('.own-front')).not.toBeNull());
      expect(stage.root.querySelector('.bt-effects')).toBeNull();
      await finishAnimations(playing);

      expect(sound.playMove.mock.calls).toEqual([
        ['typeFire', 1],
        ['heavyBlow', 1],
      ]);
      expect(sound.play).not.toHaveBeenCalled();
      expect(stage.root.querySelector('.own-front')).toBeNull();
    });

    it('uses that of Showdown for a move without one', async () => {
      const { service, sound } = setup();
      const stage = battleStage();

      const playing = service.playMove('not-a-move', stage);
      await vi.waitFor(() => expect(stage.root.querySelector('.bt-effects')).not.toBeNull());
      expect(stage.root.querySelector('.own-front')).toBeNull();
      await finishAnimations(playing);

      expect(sound.play.mock.calls).toEqual([['throw']]);
      expect(sound.playMove).not.toHaveBeenCalled();
    });

    it('uses that of Showdown when its file does not arrive', async () => {
      const { service, sound } = setup({ offline: true });
      vi.spyOn(OWN_FILES.fire, 'load').mockRejectedValue(new Error('offline'));

      await service.prepare(['ember']);
      await finishAnimations(service.playMove('ember', battleStage()));

      expect(sound.prepareMoves).toHaveBeenCalledWith(new Set());
      expect(sound.play.mock.calls).toEqual([['ember']]);
      vi.restoreAllMocks();
    });

    it('fetches ahead what paints it, and the effects of any battle', async () => {
      const loadScene = vi.fn(() => import('./own/own-scene'));
      const { service, sound } = setup({ loadScene });

      await service.prepare([]);

      expect(loadScene).toHaveBeenCalledTimes(1);
      expect([...sound.prepareMoves.mock.calls[0][0]]).toContain('criticalHit');
    });

    it('fetches ahead the sounds of the abilities of a battle, and only those', async () => {
      const { service, sound } = setup();
      await service.prepare([], ['levitate', 'not-an-ability', 'levitate']);
      const heard = [...sound.prepareMoves.mock.calls[0][0]];
      expect(heard).toContain('typeFlying');
      expect(heard).not.toContain('typeDragon');
    });

    it('shows how the blow was when the move lands, over it', async () => {
      const { service, sound, feedback } = setup();

      expect(
        await finishAnimations(
          service.playMove('ember', battleStage(), undefined, 'blow:critical'),
        ),
      ).toBe(true);

      expect(sound.playMove.mock.calls.flat()).toEqual([
        'typeFire',
        1,
        'impact',
        1,
        'criticalHit',
        1,
      ]);
      expect(feedback.vibrate).toHaveBeenCalledWith([25, 30, 40]);
    });

    it('shows it over a part of a move of several turns too', async () => {
      const { service, sound } = setup();
      const struck = vi.fn();

      await finishAnimations(
        service.playOwn('dive:2', battleStage(), undefined, { blow: 'blow:critical', struck }),
      );

      expect(struck).toHaveBeenCalledTimes(1);
      expect(sound.playMove).toHaveBeenCalledWith('criticalHit', 1);
    });

    it('leaves the blow for later when the move is not an own one, or does not land', async () => {
      const { service } = setup();
      for (const move of ['not-a-move', 'sunny-day']) {
        expect(
          await finishAnimations(service.playMove(move, battleStage(), undefined, 'blow:normal')),
        ).toBe(false);
      }
    });

    it('plays the own effect of each status, when it is caught and in its turn', async () => {
      const { service, sound } = setup();

      expect(await finishAnimations(service.playStatus('brn', battleStage()))).toBe(true);
      expect(
        await finishAnimations(service.playStatus('slp', battleStage(), undefined, 'turn')),
      ).toBe(true);

      expect(sound.playMove.mock.calls.flat().filter((it) => typeof it === 'string')).toEqual([
        'typeFire',
        'damage',
        'doze',
      ]);
    });

    it('plays the animation of an ability, and tells when it has none', async () => {
      const { service, sound } = setup();
      const over = vi.fn();

      expect(
        await finishAnimations(
          service.playAbility('intimidate', battleStage(), undefined, { over }),
        ),
      ).toBe(true);
      expect(await service.playAbility('pickup', battleStage())).toBe(false);
      expect(await service.playAbility('constructor', battleStage())).toBe(false);

      expect(over).toHaveBeenCalledTimes(1);
      expect(sound.playMove.mock.calls[0]).toEqual(['typeDark', 1]);
      expect(sound.play).not.toHaveBeenCalled();
    });

    it('goes on without the abilities when their file does not arrive', async () => {
      const { service, sound } = setup({ offline: true });

      await service.prepare([], ['intimidate']);

      expect(sound.prepareMoves).toHaveBeenCalledWith(new Set());
      expect(await service.playAbility('intimidate', battleStage())).toBe(false);
    });

    it('opens what draws the weather, with its sounds', async () => {
      const { service, sound } = setup();
      sound.playField.mockReturnValue({ level: vi.fn(), stop: vi.fn() });
      const stage = battleStage();

      const field = (await service.openField(stage.root))!;
      field.set('weather', { id: 'rain', starting: true });

      expect(sound.playField).toHaveBeenCalledWith('fieldRain');
      expect(stage.root.querySelectorAll('.own-field')).toHaveLength(6);
      gsap.globalTimeline
        .getChildren(false, true, true)
        .forEach((animation) => animation.totalTime(0.2));
      expect(sound.playMove).toHaveBeenCalledWith('typeWater', 1);
      field.close();
      expect(stage.root.querySelector('.own-field')).toBeNull();
    });

    it('uses that of Showdown when what paints it does not arrive', async () => {
      const loadScene = vi.fn(() => Promise.reject(new Error('offline')));
      const { service, sound } = setup({ loadScene });

      await service.prepare(['ember']);
      await finishAnimations(service.playMove('ember', battleStage()));
      expect(await service.playOwn('fire-spin:n', battleStage())).toBe(false);

      expect(sound.play.mock.calls).toEqual([['ember']]);
      expect(sound.playMove).not.toHaveBeenCalled();
    });

    it('stops it when aborted, with its sounds, and leaves the scene as it was', async () => {
      const { service, sound, stop } = setup();
      const stage = battleStage();
      const before = stage.root.outerHTML;
      const controller = new AbortController();

      await service.playMove('ember', stage, AbortSignal.abort());
      const playing = service.playMove('ember', stage, controller.signal);
      await vi.waitFor(() => expect(stage.root.querySelector('.own-front')).not.toBeNull());
      // GSAP's clock may not be ticking here: up to the first sound by hand
      gsap.globalTimeline
        .getChildren(false, false, true)
        .forEach((animation) => animation.time(0.2));
      expect(sound.playMove).toHaveBeenCalled();
      controller.abort();
      await playing;

      expect(stop).toHaveBeenCalledTimes(1);
      expect(stage.root.outerHTML.replaceAll(' style=""', '')).toBe(before);
    });

    it('is only its launch when nothing may move', async () => {
      const { service, sound, stop } = setup({ still: true });
      const stage = battleStage();
      const controller = new AbortController();

      await service.playMove('flame-wheel', stage, controller.signal);
      controller.abort();

      expect(sound.playMove.mock.calls).toEqual([['typeFire', 1]]);
      expect(stop).toHaveBeenCalled();
      expect(stage.root.querySelector('.own-front')).toBeNull();
    });

    it('plays the turns of a move, and tells when there is none', async () => {
      const { service, sound } = setup();

      expect(await finishAnimations(service.playOwn('fire-spin:n', battleStage()))).toBe(true);
      expect(await finishAnimations(service.playOwn('fire-spin:free', battleStage()))).toBe(true);
      expect(await service.playOwn('ember:n', battleStage())).toBe(false);

      expect(sound.playMove.mock.calls).toEqual([
        ['typeFire', 1],
        ['damage', 1],
        ['shatter', 1],
      ]);
    });

    it('leaves on the scene what waits between two turns, until the next one is there', async () => {
      const { service } = setup();
      const stage = battleStage();
      const place = document.createElement('div');
      stage.attacker.replaceWith(place);
      place.append(stage.attacker);
      const before = stage.root.outerHTML;
      const fronts = () => stage.root.querySelectorAll('.own-front').length;

      const start = await service.prepareWait('dive:wait', stage);
      expect(fronts()).toBe(0);
      let wait: Wait | undefined;
      await finishAnimations(
        service.playOwn('dive:1', stage, undefined, { over: () => (wait = start?.()) }),
      );
      // The place is hidden, so that nothing done to the sprite shows it
      expect([fronts(), place.style.opacity, stage.attacker.style.opacity]).toEqual([1, '0', '']);

      const shown = vi.fn(() => wait?.stop());
      await finishAnimations(service.playOwn('dive:2', stage, undefined, { shown }));

      expect(shown).toHaveBeenCalledTimes(1);
      expect(stage.root.outerHTML.replaceAll(' style=""', '')).toBe(before);
    });

    it('draws again what waits when the scene changes its size', async () => {
      let resized = () => undefined as void;
      const disconnect = vi.fn();
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe = vi.fn();
          disconnect = disconnect;
          constructor(told: () => void) {
            resized = told;
          }
        },
      );
      const { service } = setup();
      const stage = battleStage();
      const wait = (await service.prepareWait('dive:wait', stage))!();
      const first = stage.root.querySelector('.own-front');

      resized();
      expect(stage.root.querySelector('.own-front')).toBe(first);
      Object.defineProperty(stage.root, 'clientWidth', { value: 366 });
      resized();
      expect(stage.root.querySelectorAll('.own-front').length).toBe(1);
      expect(stage.root.querySelector('.own-front')).not.toBe(first);

      const settled = wait.settled();
      wait.stop();
      await settled;
      expect(disconnect).toHaveBeenCalled();
      expect(stage.root.querySelector('.own-front')).toBeNull();
      vi.unstubAllGlobals();
    });

    it('does not wait on the scene with nothing to show or when nothing may move', async () => {
      const { service } = setup({ still: true });
      expect(await service.prepareWait('dive:wait', battleStage())).toBeNull();
      expect(await service.prepareWait('ember:wait', battleStage())).toBeNull();
    });

    it('fetches ahead the sounds of the moves of a battle', async () => {
      const { service, sound } = setup();

      await service.prepare(['fire-spin', 'not-a-move', 'fire-spin']);

      expect([...sound.prepareMoves.mock.calls[0][0]].slice(0, 4)).toEqual([
        'typeFire',
        'impact',
        'damage',
        'shatter',
      ]);
    });
  });

  it('plays what each status did before when the own effects do not arrive', async () => {
    const { service, sound } = setup({ offline: true });
    expect(await service.playEffect('hp:heal', battleStage())).toBe(false);
    expect(await service.openField(document.body)).toBeNull();
    const statuses: BattleStatus[] = [
      'brn',
      'psn',
      'tox',
      'slp',
      'par',
      'frz',
      'confused',
      'selfhit',
    ];

    for (const status of statuses) {
      await finishAnimations(service.playStatus(status, battleStage()));
    }

    expect(sound.play.mock.calls.flat()).toEqual([
      'ember',
      'poison',
      'poison',
      'sleep',
      'zap',
      'freeze',
      'confuse',
      'hit',
    ]);
  });

  it('stops when aborted, before or while it plays', async () => {
    const { service, sound } = setup();
    const stage = battleStage();
    await service.load();

    await service.playMove('scratch', stage, AbortSignal.abort());
    const controller = new AbortController();
    vi.spyOn(OWN_FILES.normal, 'load').mockRejectedValue(new Error('offline'));
    const playing = service.playMove('scratch', stage, controller.signal);
    await new Promise((done) => setTimeout(done));
    controller.abort();
    await playing;

    expect(stage.root.querySelector('.bt-effects')).toBeNull();
    expect(sound.play.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it('only sounds when nothing may move', async () => {
    const { service, sound, feedback } = setup({ still: true, offline: true });
    const stage = battleStage();

    vi.spyOn(OWN_FILES.normalStatus, 'load').mockRejectedValue(new Error('offline'));
    await service.playMove('growl', stage);
    await service.playStatus('brn', stage);
    await service.hit(stage.root, stage.defender);
    await service.statArrows(stage.root, stage.defender, 'ATTACK ↓', true);
    await service.glow(stage.root, stage.defender);
    await service.zap(stage.root, stage.defender);

    expect(sound.play.mock.calls.flat()).toEqual([
      'growl',
      'ember',
      'hit',
      'statdown',
      'statup',
      'zap',
    ]);
    expect(stage.root.querySelector('.bt-effects, .bt-fx')).toBeNull();
    expect(feedback.vibrate).toHaveBeenCalledWith([30]);
  });

  it('hears and feels an own blow when nothing may move', async () => {
    const { service, sound, feedback } = setup({ still: true });
    const stage = battleStage();

    expect(await service.playMove('ember', stage, undefined, 'blow:critical')).toBe(false);
    expect(await service.playEffect('blow:critical', stage)).toBe(true);

    expect(sound.playMove.mock.calls).toEqual([
      ['typeFire', 1],
      ['criticalHit', 1],
    ]);
    expect(feedback.vibrate).toHaveBeenCalledWith([25, 30, 40]);
    expect(stage.root.querySelector('.own-front')).toBeNull();
  });

  it('blinks a Pokémon that is hit, with sparks and a buzz', async () => {
    const { service, feedback } = setup();
    const stage = battleStage();

    await finishAnimations(service.hit(stage.root, stage.defender, 2));

    expect(feedback.vibrate).toHaveBeenCalledWith([25, 30, 40]);
    expect(feedback.sparks).toHaveBeenCalledWith(stage.defender, expect.any(Array), 34, 'star');
  });

  it('runs arrows over a Pokémon whose stat changes, with its label', async () => {
    const { service, sound } = setup();
    const stage = battleStage();

    const dropping = service.statArrows(stage.root, stage.defender, 'ATTACK ↓', true);
    expect(stage.root.querySelectorAll('.hb-arrow.down')).toHaveLength(4);
    expect(snapshotHtml(stage.root.querySelector('.bt-fx')!)).toMatchSnapshot();
    await finishAnimations(dropping);
    const rising = service.statArrows(stage.root, stage.defender, 'SPEED ↑', false);
    expect(stage.root.querySelectorAll('.bt-fx')).toHaveLength(1);
    expect(stage.root.querySelector('.hb-chip.up')!.textContent).toBe('SPEED ↑');
    await finishAnimations(rising);

    expect(sound.play.mock.calls.flat()).toEqual(['statdown', 'statup']);
  });

  it('glows in the colour of the type and blinks bolts, then takes them away', async () => {
    const { service } = setup();
    const stage = battleStage();

    const fire = service.glow(stage.root, stage.defender);
    expect(snapshotHtml(stage.root.querySelector('.bt-fx')!)).toMatchSnapshot();
    await finishAnimations(fire);
    const water = service.glow(stage.root, stage.defender, '#6390f0');
    expect(stage.root.querySelector('.hb-glow.typed')).not.toBeNull();
    await finishAnimations(water);
    const zapping = service.zap(stage.root, stage.defender);
    expect(snapshotHtml(stage.root.querySelector('.bt-fx')!)).toMatchSnapshot();
    await finishAnimations(zapping);
  });
});

describe('the animations copied from Showdown', () => {
  afterEach(() => {
    gsap.globalTimeline.clear();
    document.body.innerHTML = '';
  });

  // Without playing them: building an animation already runs all of its steps
  it.each([
    ['moves', BattleMoveAnims],
    ['shared', BattleOtherAnims],
    ['statuses', BattleStatusAnims],
  ] as [string, Record<string, AnimData>][])(
    '%s all run on our scene, with effects that exist',
    (_, table) => {
      const unknown = new Set<string>();
      const effects = new Proxy(BattleEffects, {
        get(known, key: string) {
          if (!(key in known)) {
            unknown.add(key);
          }
          return known[key];
        },
      }) as Record<string, SpriteData>;
      const stage = battleStage();
      const failures: string[] = [];

      for (const [id, animation] of Object.entries(table)) {
        const scene = new ShowdownScene(stage, effects, { calm: false });
        try {
          scene.run(animation);
        } catch (error) {
          failures.push(`${id}: ${error}`);
        }
        scene.timeline.kill();
        stage.root.querySelectorAll('.bt-effects, .bt-backgrounds').forEach((it) => it.remove());
      }

      expect(failures).toEqual([]);
      expect([...unknown]).toEqual([]);
    },
    120_000,
  );

  it('have their pictures in the app', () => {
    const missing = Object.values(BattleEffects)
      .map(({ url }) => url)
      .filter((url) => url && !existsSync(`public/${url}`));

    expect(missing).toEqual([]);
  });

  it('cover every move of the game that can be learnt', () => {
    const disabled: string[] = JSON.parse(
      readFileSync('../backend/src/main/resources/pokedex/disabled-moves.json', 'utf8'),
    );
    const without = Object.keys(catalog.moves).filter(
      (move) =>
        !disabled.includes(move) &&
        !(showdownId(move) in BattleMoveAnims) &&
        !(showdownId(move) in DESIGN_MOVE_ANIMS),
    );

    expect(without).toEqual([]);
  });
});
