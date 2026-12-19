import { gsap } from 'gsap';
import { battleStage } from '../../testing/battle-stage';
import { finishAnimations } from '../../testing/game-speed';
import { ballisticDown, ballisticUp, curves, quadDown, quadUp } from './easing';
import { ShowdownScene, Stage } from './scene';
import { AnimData } from './scene-types';

const EFFECTS = { ball: { url: 'ball.png', w: 100, h: 50 } };

describe('ShowdownScene', () => {
  afterEach(() => {
    gsap.globalTimeline.clear();
    document.body.innerHTML = '';
  });

  function setup({ calm = false, rival = false } = {}) {
    const stage = battleStage({ attackerIsRival: rival });
    return { stage, scene: new ShowdownScene(stage, EFFECTS, { calm }) };
  }

  const effects = (stage: Stage) =>
    Array.from(stage.root.querySelectorAll<HTMLElement>('.bt-effects > *'));

  it('lays the depth of Showdown along the line between both Pokémon', () => {
    const { scene } = setup();

    expect(scene.base(0)).toEqual({ x: 100, y: 300 });
    expect(scene.base(200)).toEqual({ x: 346, y: 300 });
    expect([scene.scale(0), scene.scale(200), scene.scale(0, true), scene.scale(400)]).toEqual([
      1.5, 1, 2, 0.5,
    ]);
    expect(scene.scale(800)).toBe(0.1);
  });

  it('moves an effect from place to place, then grows it as it bursts', () => {
    const { scene, stage } = setup();

    scene.showEffect(
      'ball',
      { x: 0, y: 0, z: 0, scale: 1 },
      { z: 200, time: 400 },
      'linear',
      'explode',
    );
    const [ball] = effects(stage);
    scene.timeline.progress(0.0001);
    expect([ball.style.left, ball.style.top, ball.style.width]).toEqual(['25px', '263px', '150px']);

    scene.timeline.time(0.4);
    expect([ball.style.left, ball.style.width, ball.style.opacity]).toEqual([
      '296px',
      '100px',
      '1',
    ]);

    scene.timeline.progress(1);
    expect(scene.timeline.duration()).toBeCloseTo(0.6);
    expect([ball.style.width, ball.style.opacity]).toEqual(['300px', '0']);
  });

  it('holds an effect back until its time, and fades it out', () => {
    const { scene, stage } = setup();

    scene.wait(1000);
    scene.showEffect('ball', { time: 500 }, { time: 800 }, 'decel', 'fade');
    const [ball] = effects(stage);
    scene.timeline.time(1.4);
    expect(ball.style.opacity).toBe('0');
    expect(scene.timeline.duration()).toBeCloseTo(1.9);
  });

  it('animates an effect again after what it was doing', () => {
    const { scene, stage } = setup();

    const handle = scene.showEffect('ball', {}, { time: 200 }, 'swing');
    scene.animateEffect(handle, 'ball', { z: 100 }, { time: 300 }, 'accel');

    expect(handle.time).toBeCloseTo(0.5);
    expect(effects(stage)).toHaveLength(1);
  });

  it('draws an effect without a picture as an empty box, with any extra style', () => {
    const { scene, stage } = setup();

    scene.showEffect('mist', {}, {}, 'linear', undefined, { filter: 'invert(1)' });

    const [mist] = effects(stage);
    expect(mist.tagName).toBe('DIV');
    expect(mist.className).toBe('bt-effect--mist');
    expect(mist.style.filter).toBe('invert(1)');
  });

  it('moves the Pokémon, and copies of them are as big as they are', () => {
    const { scene, stage } = setup();
    let size: unknown;
    const animation: AnimData = {
      anim(_, [attacker, defender]) {
        const { w, h, url } = attacker.sp;
        size = { w: w * scene.scale(0, true), h: h * scene.scale(0, true), url };
        attacker.anim({ z: defender.z, y: 80, time: 400 }, 'ballistic');
        defender.delay(100).anim({ x: defender.leftof(10), opacity: 0, time: 200 });
      },
    };

    scene.run(animation);
    scene.timeline.progress(1);

    expect(size).toMatchObject({ w: 80, h: 80, url: expect.stringContaining('back.png') });
    expect(gsap.getProperty(stage.attacker, 'x')).toBe(246);
    expect(gsap.getProperty(stage.attacker, 'y')).toBe(-80);
    expect(gsap.getProperty(stage.attacker, 'scaleX')).toBeCloseTo(0.5);
    expect(stage.defender.style.opacity).toBe('0');
    expect(scene.timeline.duration()).toBeCloseTo(0.4);
  });

  it('mirrors the sides when the rival attacks', () => {
    const { scene } = setup({ rival: true });

    scene.run({
      anim(_, [attacker, defender]) {
        expect([attacker.z, defender.z]).toEqual([200, 0]);
        expect([attacker.behind(10), attacker.leftof(10)]).toEqual([210, 10]);
        expect([defender.behind(10), defender.leftof(10)]).toEqual([-10, -10]);
      },
    });
    expect(scene.base(0)).toEqual({ x: 100, y: 300 });
  });

  it('flashes the background and shakes the ground', () => {
    const { scene, stage } = setup();

    scene.backgroundEffect('#000000', 750, 0.6, 100);
    scene.$bg.delay(100).animate({ top: -100, bottom: -10 }, 100);
    scene.timeline.time(0.35);

    const background = stage.root.querySelector<HTMLElement>('.bt-background')!;
    expect(stage.backdrop!.nextElementSibling).toBe(background.parentElement);
    expect(background.style.opacity).toBe('0.6');
    expect(gsap.getProperty(stage.backdrop!, 'y')).toBe(-10);
    expect(scene.timeline.duration()).toBeCloseTo(1.1);
  });

  it('leaves the Pokémon and the background still with calm motion', () => {
    const { scene, stage } = setup({ calm: true });

    scene.backgroundEffect('#000000', 750);
    scene.$bg.animate({ top: -100 }, 100);
    scene.run({ anim: (_, [attacker]) => void attacker.anim({ z: 200 }) });
    scene.showEffect('ball', {}, { z: 200 }, 'linear');
    scene.timeline.progress(1);

    expect(stage.root.querySelector('.bt-background')).toBeNull();
    expect(gsap.getProperty(stage.attacker, 'x')).toBe(0);
    expect(gsap.getProperty(stage.backdrop!, 'y')).toBe(0);
    expect(effects(stage)).toHaveLength(1);
  });

  it('cleans the scene when it ends, played or cancelled', async () => {
    const { scene, stage } = setup();
    scene.showEffect('ball', {}, { time: 1 }, 'linear');
    await finishAnimations(scene.play().finished);
    expect(stage.root.querySelector('.bt-effects')).toBeNull();

    const next = new ShowdownScene(stage, EFFECTS, { calm: false });
    next.run({ anim: (_, [attacker]) => void attacker.anim({ z: 200, time: 5000 }) });
    const playback = next.play();
    playback.cancel();
    playback.cancel();
    await playback.finished;
    expect(stage.root.querySelector('.bt-effects')).toBeNull();
    expect(stage.attacker.style.transform).toBe('');
  });
});

describe('curves', () => {
  it('bends the height of the thrown ones by where they go', () => {
    expect(curves('ballistic', true, true).top).toBe(ballisticUp);
    expect(curves('ballistic', false, true).top).toBe(ballisticDown);
    expect(curves('ballisticUnder', true, true).top).toBe(ballisticDown);
    expect(curves('ballistic2', true, true).top).toBe(quadUp);
    expect(curves('ballistic2Back', false, false).top).toBe(quadDown);
    expect(curves('ballistic2Under', true, true).top).toBe(quadDown);
    expect(curves('accel', true, true)).toEqual({ main: quadDown, top: quadDown });
    expect(curves(undefined, true, true)).toEqual({ main: 'none', top: 'none' });
  });

  it('is the curves of Showdown', () => {
    expect([ballisticUp(0.5), ballisticDown(0.5), quadUp(0.5), quadDown(0.5)]).toEqual([
      1.25, -0.25, 0.75, 0.25,
    ]);
  });
});
