import { TestBed } from '@angular/core/testing';
import { gsap } from 'gsap';
import { setGameSpeed } from '../../testing/game-speed';
import { BALLS, DEFAULT_BALL } from './balls/ball-catalog';
import { BURSTS, CaptureAnimator, SMALLEST_RING, Stage } from './capture-animator';
import { frameByFrame } from '../../testing/frame-by-frame';
import { CONFETTI, VIBRATE } from '../../shared/Feedback/effects-tokens';
import { throwAnimation } from './balls/ball-catalog';
import { SPARKLE_EFFECT } from '../../Shop/effect-catalog';
import { NO_MOTION } from '../../shared/reduced-motion';
import { PLATFORM_ID } from '@angular/core';

const FROM = { x: 0, y: -20 };
const TO = { x: 30, y: -200 };
/** A busy CI runner, measuring coverage, takes several times longer than usual */
const SLOW = { timeout: 5000 };
const SLOW_TEST = 20_000;

describe('CaptureAnimator', () => {
  afterEach(() => {
    setGameSpeed(1);
    document.body.innerHTML = '';
  });

  function setup(reducedMotion = false) {
    const confetti = {
      fire: vi.fn(),
      clear: vi.fn(),
      textShape: vi.fn(() => ({ type: 'bitmap' })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: CONFETTI, useValue: confetti },
        { provide: NO_MOTION, useValue: () => reducedMotion },
      ],
    });
    const element = () => document.body.appendChild(document.createElement('div'));
    const stage: Stage = {
      scene: element(),
      ball: element(),
      mover: element(),
      target: element(),
      overlay: element(),
    };
    return { animator: TestBed.inject(CaptureAnimator), confetti, stage };
  }

  const pause = () => new Promise((resolve) => setTimeout(resolve, 60));

  it('vibrates in the browser where it can, and never on the server', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    TestBed.configureTestingModule({});
    const buzz = TestBed.inject(VIBRATE);
    buzz([30, 40, 30]);
    buzz([]);
    expect(vibrate.mock.calls).toEqual([[[30, 40, 30]]]);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    TestBed.inject(VIBRATE)([60]);
    expect(vibrate).toHaveBeenCalledTimes(1);

    // Without vibration, as on iOS Safari, nothing breaks
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true });
    TestBed.resetTestingModule();
    expect(() => TestBed.inject(VIBRATE)([60])).not.toThrow();
  });

  it('draws every burst', () => {
    expect(
      Object.fromEntries(
        Object.entries(BURSTS).map(([name, burst]) => [name, burst({ x: 0.5, y: 0.25 })]),
      ),
    ).toMatchSnapshot();
  });

  it('closes the ring until it is stopped', async () => {
    const { animator, stage } = setup();
    setGameSpeed(20);

    const ring = animator.startRing(stage.target, 2);
    expect(ring.size()).toBe(1);
    await vi.waitFor(() => expect(ring.size()).toBeLessThan(0.9));
    expect(ring.size()).toBeGreaterThanOrEqual(SMALLEST_RING);
    ring.stop();
    const stopped = ring.size();
    await pause();
    expect(ring.size()).toBe(stopped);
  });

  it(
    'moves the pokemon until it is paused or stopped',
    async () => {
      const { animator, stage } = setup();
      setGameSpeed(10);
      Object.defineProperty(stage.scene, 'clientWidth', { value: 500 });

      const motion = animator.startMovement(stage.scene, stage.mover, 'wild', 90);
      await vi.waitFor(() => expect(stage.mover.style.transform).toContain('translate'), SLOW);
      motion.pause();
      const paused = stage.mover.style.transform;
      await pause();
      expect(stage.mover.style.transform).toBe(paused);
      motion.resume();
      await vi.waitFor(() => expect(stage.mover.style.transform).not.toBe(paused), SLOW);
      motion.stop();
      animator.rest(stage.mover);
      expect(stage.mover.style.transform).toBe('');
    },
    SLOW_TEST,
  );

  it('measures from the middle of one element to another', () => {
    const { animator, stage } = setup();
    const at = (element: Element, left: number, top: number) =>
      vi
        .spyOn(element, 'getBoundingClientRect')
        .mockReturnValue({ left, top, width: 10, height: 20 } as DOMRect);
    at(stage.ball, 100, 300);
    at(stage.mover, 130, 100);

    expect(animator.offset(stage.ball, stage.mover)).toEqual({ x: 30, y: -200 });

    // The styles that move the ball count in the pixels of a zoomed page
    Object.defineProperty(document.documentElement, 'currentCSSZoom', {
      value: 2,
      configurable: true,
    });
    expect(animator.offset(stage.ball, stage.mover)).toEqual({ x: 15, y: -100 });
    Reflect.deleteProperty(document.documentElement, 'currentCSSZoom');
  });

  it('follows the finger, and springs back', async () => {
    const { animator, stage } = setup();
    setGameSpeed(10);

    animator.drag(stage.ball, { x: 15, y: -40 });
    expect(stage.ball.style.transform).toContain('15px');
    await animator.snapBack(stage.ball);
    expect(stage.ball.style.transform).not.toContain('15px');
  });

  it(
    'acts out a whole capture, with trail and particles',
    async () => {
      const { animator, confetti, stage } = setup();
      setGameSpeed(3);
      const ultra = BALLS.find(({ name }) => name === 'ultra-ball')!.animation;

      // The trail leaves a puff every few frames, so the frames must not depend on the machine
      await frameByFrame(animator.fly(stage, ultra, FROM, TO));
      expect(stage.ball.style.transform).toContain('30px');
      expect(confetti.fire).toHaveBeenCalled();
      setGameSpeed(20);
      await animator.absorb(stage, ultra, TO);
      expect(stage.target.style.opacity).toBe('0');
      const onShake = vi.fn();
      const onTension = vi.fn();
      await animator.shake(stage, ultra, 2, onShake, onTension);
      expect(onShake).toHaveBeenCalledTimes(2);
      expect(onTension).not.toHaveBeenCalled();
      // Each shake is bigger than the one before
      const moves = vi.spyOn(gsap.core.Timeline.prototype, 'to');
      await animator.shake(stage, ultra, 3, onShake, onTension);
      const angles = moves.mock.calls
        .map(([, vars]) => (vars as unknown as gsap.TweenVars).rotation)
        .filter((angle): angle is number => typeof angle === 'number' && angle > 0);
      moves.mockRestore();
      expect(onShake).toHaveBeenCalledTimes(5);
      expect(onTension).toHaveBeenCalledTimes(1);
      expect(onTension.mock.invocationCallOrder[0]).toBeLessThan(
        onShake.mock.invocationCallOrder[4],
      );
      expect(angles).toEqual([1, 1.2, 1.4].map((growth) => ultra.wobble * growth));
      expect(stage.overlay.style.opacity).toBe('0');
      await animator.shake(stage, ultra, 0);
      confetti.fire.mockClear();
      await animator.celebrate(stage, ultra);
      expect(confetti.fire).toHaveBeenCalledTimes(2);

      animator.reset(stage);
      expect(stage.target.style.opacity).toBe('');
      expect(stage.ball.style.transform).toBe('');
    },
    SLOW_TEST,
  );

  it(
    'freezes on impact, and shakes, flashes and sparks more the better the throw',
    async () => {
      const { animator, confetti, stage } = setup();
      setGameSpeed(20);
      const moves = vi.spyOn(gsap.core.Timeline.prototype, 'to');
      const effects: Record<string, { flash: boolean; shake: boolean }> = {};

      for (const quality of ['normal', 'nice', 'great', 'excellent'] as const) {
        animator.reset(stage);
        moves.mockClear();
        await animator.impact(stage, DEFAULT_BALL.animation, quality);
        const targets = moves.mock.calls.map(([target]) => target);
        effects[quality] = {
          flash: targets.includes(stage.overlay),
          shake: targets.includes(stage.scene),
        };
      }
      moves.mockRestore();

      expect(effects).toEqual({
        normal: { flash: false, shake: false },
        nice: { flash: true, shake: false },
        great: { flash: true, shake: true },
        excellent: { flash: true, shake: true },
      });
      expect(confetti.fire.mock.calls.map(([options]) => options.particleCount)).toEqual([
        6, 12, 24,
      ]);
      expect(stage.overlay.style.opacity).toBe('0');
      // The scene ends where it started
      expect(gsap.getProperty(stage.scene, 'x')).toBe(0);
    },
    SLOW_TEST,
  );

  it('only freezes on impact without motion', async () => {
    const { animator, confetti, stage } = setup(true);

    await animator.impact(stage, DEFAULT_BALL.animation, 'excellent');

    expect(confetti.fire).not.toHaveBeenCalled();
    // Neither flashed nor shaken
    expect(stage.overlay.style.opacity).toBe('');
  });

  it('drops a ball that misses, and lets a pokemon break out', async () => {
    const { animator, stage } = setup();
    setGameSpeed(20);

    await animator.miss(stage, TO);
    expect(stage.ball.style.opacity).toBe('0');
    await animator.absorb(stage, DEFAULT_BALL.animation, TO);
    await animator.breakOut(stage);
    expect(stage.target.style.opacity).toBe('1');
  });

  it('draws the waves of an impact around the ball, never moving the overlay', async () => {
    const { animator, stage } = setup(true);
    const at = (element: Element, left: number, top: number, width: number, height: number) =>
      vi
        .spyOn(element, 'getBoundingClientRect')
        .mockReturnValue({ left, top, width, height } as DOMRect);
    at(stage.overlay, 0, 0, 400, 800);
    at(stage.ball, 80, 180, 40, 40);
    const backgrounds: Record<string, string> = {};

    for (const impact of ['shockwave', 'ripple', 'implosion', 'darkness'] as const) {
      animator.reset(stage);
      await animator.absorb(stage, { ...DEFAULT_BALL.animation, impact }, TO);
      backgrounds[impact] = stage.overlay.style.background;
      expect(stage.overlay.style.transform).toBe('');
      expect(stage.overlay.style.scale).toBe('');
    }

    expect(backgrounds).toMatchSnapshot();
  });

  it(
    'plays the moves of every ball, without motion when asked to',
    async () => {
      const { animator, confetti, stage } = setup(true);

      for (const { animation } of BALLS) {
        animator.reset(stage);
        await animator.fly(stage, { ...animation, trail: true }, FROM, TO);
        await animator.absorb(stage, animation, TO);
        await animator.shake(stage, animation, 3);
        await animator.celebrate(stage, animation);
        await animator.sparkle(stage);
        await animator.breakOut(stage);
      }

      expect(confetti.fire).not.toHaveBeenCalled();
    },
    SLOW_TEST,
  );

  it('bursts from the sides of the game, not from the edges of the page', async () => {
    const { animator, confetti, stage } = setup();
    setGameSpeed(20);
    vi.spyOn(stage.scene, 'getBoundingClientRect').mockReturnValue({
      left: window.innerWidth * 0.25,
      right: window.innerWidth * 0.5,
    } as DOMRect);
    const quick = BALLS.find(({ name }) => name === 'quick-ball')!.animation;

    await animator.celebrate(stage, quick);

    expect(confetti.fire.mock.calls.map(([options]) => options.origin.x)).toEqual([0.25, 0.5]);
  });

  it(
    'bursts into the particles of the ball as it shuts',
    async () => {
      const { animator, confetti, stage } = setup();
      setGameSpeed(20);

      await animator.celebrate(stage, DEFAULT_BALL.animation);

      expect(confetti.fire.mock.calls.map(([options]) => options.particleCount)).toEqual([80]);
      expect(stage.overlay.style.opacity).toBe('0');
    },
    SLOW_TEST,
  );

  it('makes a shiny pokemon sparkle, without particles when asked for less motion', async () => {
    const { animator, confetti, stage } = setup();
    setGameSpeed(20);

    await animator.sparkle(stage);

    expect(confetti.fire).toHaveBeenCalledTimes(2);
    expect(confetti.fire.mock.calls[0][0].shapes).toEqual(['star']);
    expect(stage.target.style.filter).toBe('');
  });

  it('draws each text particle once', async () => {
    const { animator, confetti, stage } = setup();
    setGameSpeed(20);
    const love = BALLS.find(({ name }) => name === 'love-ball')!.animation;

    await animator.celebrate(stage, love);
    await animator.celebrate(stage, love);

    expect(confetti.textShape.mock.calls).toEqual([['❤', '#fd79a8']]);
  });

  it('keeps the particles inside a canvas when the stage has one', async () => {
    const { animator, confetti, stage } = setup();
    setGameSpeed(20);
    const canvas = document.body.appendChild(document.createElement('canvas'));
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 100,
      width: 200,
      height: 100,
    } as DOMRect);

    await animator.celebrate({ ...stage, canvas }, DEFAULT_BALL.animation);
    animator.clear(canvas);

    const [options, target] = confetti.fire.mock.calls[0];
    // The ball of the test is at the corner of the screen, left and above the canvas
    expect(options.origin).toEqual({ x: -0.5, y: -1 });
    expect(target).toBe(canvas);
    // Slower than over the page, or they would leave the canvas at once
    expect(options.startVelocity).toBe(BURSTS.fountain({ x: 0, y: 0 })[0].startVelocity! / 2);
    expect(confetti.clear).toHaveBeenCalledWith(canvas);
  });

  it(
    'plays the Sparkle with its trail, its burst and its ring, and clears them',
    async () => {
      const { animator, confetti, stage } = setup();
      setGameSpeed(20);
      const animation = throwAnimation(DEFAULT_BALL, SPARKLE_EFFECT.ball);
      // As on screen, where the overlay is inside the scene
      stage.scene.append(stage.overlay);
      const inserted = vi.spyOn(stage.scene, 'insertBefore');

      await animator.fly(stage, animation, { x: 0, y: 0 }, { x: 10, y: -200 });
      await animator.impact(stage, animation, 'normal');
      await animator.absorb(stage, animation, { x: 10, y: -200 });

      // Once each: GSAP puts an element back where it was after measuring it, as jsdom lays nothing out
      const drawn = [...new Set(inserted.mock.calls.map(([node]) => node as HTMLElement))].map(
        (node) => node.dataset?.['sparkle'],
      );
      expect(drawn.filter((kind) => kind === 'glow')).toHaveLength(5);
      expect(drawn.filter((kind) => kind === 'burst')).toHaveLength(1);
      expect(drawn.filter((kind) => kind === 'ring')).toHaveLength(1);
      // Its own sparkles take the place of the sparks
      expect(confetti.fire).not.toHaveBeenCalled();
      expect(stage.ball.style.filter).toContain('drop-shadow');

      animator.reset(stage);
      expect(document.querySelectorAll('[data-sparkle]')).toHaveLength(0);
      expect(stage.ball.style.filter).toBe('');
    },
    SLOW_TEST,
  );

  it('draws none of the Sparkle without motion', async () => {
    const { animator, stage } = setup(true);
    const animation = throwAnimation(DEFAULT_BALL, SPARKLE_EFFECT.ball);

    await animator.fly(stage, animation, { x: 0, y: 0 }, { x: 10, y: -200 });
    await animator.impact(stage, animation, 'excellent');
    await animator.absorb(stage, animation, { x: 10, y: -200 });

    expect(document.querySelectorAll('[data-sparkle]')).toHaveLength(0);
    expect(stage.ball.style.filter).toBe('');
  });
});
