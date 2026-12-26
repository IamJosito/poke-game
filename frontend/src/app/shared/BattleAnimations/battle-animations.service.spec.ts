import { TestBed } from '@angular/core/testing';
import { gsap } from 'gsap';
import { SoundService } from '../../sound/sound.service';
import { battleStage } from '../../testing/battle-stage';
import { fakeCanvas } from '../../testing/fake-canvas';
import { finishAnimations } from '../../testing/game-speed';
import { FeedbackService } from '../Feedback/feedback.service';
import { CALM_MOTION, NO_MOTION } from '../reduced-motion';
import {
  BattleAnimationsService,
  ABILITIES_LOADER,
  EFFECTS_LOADER,
  ITEMS_LOADER,
  OWN_FIELD_LOADER,
  OWN_SCENE_LOADER,
} from './battle-animations.service';
import { OWN_FILES } from './own/moves';
import type { Wait } from './own/own-scene';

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
          ? [EFFECTS_LOADER, ABILITIES_LOADER, OWN_FIELD_LOADER, ITEMS_LOADER].map((provide) => ({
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

  describe('with an own animation', () => {
    beforeEach(() => fakeCanvas());

    it('plays it with its sounds at its own speed', async () => {
      const { service, sound } = setup();
      const stage = battleStage();

      const playing = service.playMove('flame-wheel', stage);
      await vi.waitFor(() => expect(stage.root.querySelector('.own-front')).not.toBeNull());
      await finishAnimations(playing);

      expect(sound.playMove.mock.calls).toEqual([
        ['typeFire', 1],
        ['heavyBlow', 1],
      ]);
      expect(sound.play).not.toHaveBeenCalled();
      expect(stage.root.querySelector('.own-front')).toBeNull();
    });

    it.each([false, true])('leaves a picture that touches nobody, still or not', async (still) => {
      const { service, sound } = setup({ still });
      const stage = battleStage();
      const before = stage.root.outerHTML;

      const doll = (await service.stand('substitute:stands', stage))!();
      expect(stage.root.querySelector('.own-standing')).not.toBeNull();
      expect(stage.attacker.getAttribute('style')).toBeNull();
      expect(sound.playMove).not.toHaveBeenCalled();

      doll.stop();
      expect(stage.root.outerHTML).toBe(before);
    });

    it('leaves nothing without its files', async () => {
      const { service } = setup({ offline: true });
      expect(await service.stand('substitute:stands', battleStage())).toBeNull();
    });

    it('is only the sound of a blow without its file, and the battle goes on', async () => {
      const { service, sound } = setup({ offline: true });
      const stage = battleStage();
      const before = stage.root.outerHTML;
      vi.spyOn(OWN_FILES.fire, 'load').mockRejectedValue(new Error('offline'));

      await service.prepare(['ember']);
      expect(sound.prepareMoves).toHaveBeenCalledWith(new Set());

      // The blow has been heard, so it is not told again with the damage
      expect(await service.playMove('ember', stage, undefined, 'blow:normal')).toBe(true);
      expect(await service.playMove('sunny-day', stage)).toBe(false);
      expect(await service.playMove('not-a-move', stage, AbortSignal.abort())).toBe(false);

      expect(sound.play.mock.calls).toEqual([['hit'], ['hit']]);
      expect(sound.playMove).not.toHaveBeenCalled();
      expect(stage.root.outerHTML).toBe(before);
      vi.restoreAllMocks();
    });

    it('does not wait for a file that never arrives', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const never = () => new Promise<never>(() => undefined);
      const { service, sound } = setup({ loadScene: never });
      vi.spyOn(OWN_FILES.fire, 'load').mockImplementation(never);
      const stage = battleStage();

      const move = service.playMove('ember', stage, undefined, 'blow:normal');
      const ability = service.playAbility('intimidate', stage);
      const wait = service.prepareWait('dive:wait', stage);
      await vi.advanceTimersByTimeAsync(2900);
      expect(sound.play).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(3200);

      expect(await Promise.all([move, ability, wait])).toEqual([true, false, null]);
      expect(sound.play.mock.calls).toEqual([['hit']]);
      vi.useRealTimers();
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

    it('plays what an item does, with the sound it is given', async () => {
      const { service, sound } = setup();
      const stage = battleStage();

      expect(
        await finishAnimations(service.playItem('protect', 'berryBite', stage, undefined, 'water')),
      ).toBe(true);
      service.soundItem('itemUse');

      expect(sound.playMove.mock.calls).toEqual([
        ['berryBite', 1],
        ['itemUse', 1],
      ]);
      expect(stage.root.querySelector('.own-front')).toBeNull();
    });

    it('only sounds without motion, and tells when the items cannot be shown', async () => {
      const still = setup({ still: true });
      expect(await still.service.playItem('break', 'itemBreak', battleStage())).toBe(true);
      expect(still.sound.playMove).toHaveBeenCalledWith('itemBreak', 1);

      TestBed.resetTestingModule();
      const { service, sound } = setup({ offline: true });
      expect(await service.playItem('break', 'itemBreak', battleStage())).toBe(false);
      expect(sound.playMove).not.toHaveBeenCalled();
    });

    it('fetches ahead the sounds of the items only when somebody holds one', async () => {
      const { service, sound } = setup();
      await service.prepare([]);
      const heard = () => sound.prepareMoves.mock.calls.flatMap(([sounds]) => [...sounds]);
      expect(heard()).not.toContain('itemUse');
      await service.prepare([], [], true);
      expect(heard()).toEqual(expect.arrayContaining(['itemUse', 'berryBite', 'itemBreak']));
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

    it('leaves the blow for later when the move does not land', async () => {
      const { service } = setup();
      expect(
        await finishAnimations(
          service.playMove('sunny-day', battleStage(), undefined, 'blow:normal'),
        ),
      ).toBe(false);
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

    it('is only the sound of a blow too when what paints it does not arrive', async () => {
      const loadScene = vi.fn(() => Promise.reject(new Error('offline')));
      const { service, sound } = setup({ loadScene });

      await service.prepare(['ember']);
      await finishAnimations(service.playMove('ember', battleStage()));
      expect(await service.playOwn('fire-spin:n', battleStage())).toBe(false);

      expect(sound.play.mock.calls).toEqual([['hit']]);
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

  it('only sounds a status whose effect does not arrive', async () => {
    const { service, sound } = setup({ offline: true });
    expect(await service.playEffect('hp:heal', battleStage())).toBe(false);
    expect(await service.openField(document.body)).toBeNull();

    // That of the last one is heard with its damage
    for (const status of ['brn', 'confused', 'selfhit'] as const) {
      expect(await service.playStatus(status, battleStage())).toBe(false);
    }

    expect(sound.play.mock.calls).toEqual([['hit'], ['hit']]);
  });

  it('only sounds a blow when nothing may move', async () => {
    const { service, sound, feedback } = setup({ still: true });
    const stage = battleStage();

    await service.hit(stage.root, stage.defender);

    expect(sound.play.mock.calls).toEqual([['hit']]);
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
});
