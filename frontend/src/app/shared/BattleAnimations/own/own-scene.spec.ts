import { gsap } from 'gsap';
import { battleStage } from '../../../testing/battle-stage';
import { fakeCanvas } from '../../../testing/fake-canvas';
import { OWN_ANIMATIONS as ANIMATIONS } from '../../../testing/own-animations';
import { playAt } from '../../game-speed';
import flyingMore from './moves/flying-more';
import { OwnScene } from './own-scene';

const PICTURE = 1 / 30;

describe('OwnScene', () => {
  let canvas: ReturnType<typeof fakeCanvas>;

  beforeEach(() => {
    canvas = fakeCanvas();
    // GSAP's clock is moved by hand
    gsap.ticker.remove(gsap.updateRoot);
  });

  afterEach(() => {
    playAt(1);
    gsap.ticker.add(gsap.updateRoot);
    gsap.globalTimeline.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  const silent = { calm: false, sound: () => () => undefined };

  it('goes on from where it was when the speed changes', () => {
    const scene = new OwnScene(battleStage(), ANIMATIONS['flamethrower'], silent);
    const show = vi.spyOn(scene, 'show');
    const from = gsap.ticker.time;
    const at = (seconds: number) => {
      gsap.ticker.time = from + seconds;
      gsap.updateRoot(gsap.ticker.time);
    };
    scene.play();
    at(0.5);
    playAt(2);
    at(0.9);

    expect(show.mock.calls.map(([t]) => +t.toFixed(2))).toEqual([0, 0.5, 1.3]);
  });

  it('silences what still sounds when it is cut, once', async () => {
    const stop = vi.fn();
    const scene = new OwnScene(battleStage(), ANIMATIONS['ember'], {
      calm: false,
      sound: () => stop,
    });
    const playback = scene.play();
    gsap.ticker.time += 0.2;
    gsap.updateRoot(gsap.ticker.time);

    playback.cancel();
    playback.cancel();
    await playback.finished;

    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('waits in a loop under the other moves, and ends its round before the next turn', async () => {
    const stage = battleStage();
    const place = document.createElement('div');
    stage.attacker.replaceWith(place);
    place.append(stage.attacker);
    const before = stage.root.outerHTML;
    const scene = new OwnScene(stage, ANIMATIONS['dive:wait'], { ...silent, waiting: true });
    const show = vi.spyOn(scene, 'show');
    const from = gsap.ticker.time;
    const at = (seconds: number) => {
      gsap.ticker.time = from + seconds;
      gsap.updateRoot(gsap.ticker.time);
      return +show.mock.calls.at(-1)![0].toFixed(2);
    };

    const wait = scene.loop();
    expect([at(1.5), at(2.5), at(4.75)]).toEqual([1.5, 0.5, 0.75]);
    expect(place.style.opacity).toBe('0');
    // Nothing covers the scene meanwhile
    const covers = [...stage.root.querySelectorAll<HTMLElement>('.own-cover')];
    expect(covers.map(({ style }) => (style.opacity === '0' ? '' : style.background))).toEqual([
      'rgba(12, 14, 44, 0)',
      '',
      '',
      '',
      '',
    ]);
    expect([stage.attacker, stage.defender].map((it) => it.getAttribute('style'))).toEqual([
      null,
      null,
    ]);

    let settled = false;
    const round = wait.settled().then(() => (settled = true));
    at(5.5);
    await Promise.resolve();
    expect(settled).toBe(false);
    at(6.1);
    await round;
    // It stays until the next part is on the scene
    expect(stage.root.querySelector('.own-front')).not.toBeNull();

    wait.stop();
    wait.stop();
    expect(stage.root.outerHTML.replaceAll(' style=""', '')).toBe(before);
  });

  it('takes both out of sight while it waits, if the move does', () => {
    const stage = battleStage();
    const places = [stage.attacker, stage.defender].map((sprite) => {
      const place = document.createElement('div');
      sprite.replaceWith(place);
      place.append(sprite);
      return place;
    });
    const scene = new OwnScene(stage, flyingMore['sky-drop:wait'], {
      ...silent,
      waiting: true,
      both: true,
    });
    scene.show(0.5);
    expect(places.map(({ style }) => style.opacity)).toEqual(['0', '0']);
    scene.remove();
    expect(places.map(({ style }) => style.opacity)).toEqual(['', '']);
  });

  it('tints the place of who waits', () => {
    const stage = battleStage();
    const scene = new OwnScene(stage, ANIMATIONS['solar-beam:wait'], { ...silent, waiting: true });
    scene.show(0.5);
    expect(stage.root.style.filter).toMatch(/tint/);
    expect(stage.root.querySelector('feColorMatrix')!.parentElement!.getAttribute('width')).toBe(
      '3',
    );
    scene.remove();
  });

  it('puts the effects and the light around the Pokémon, and moves them', () => {
    const stage = battleStage();
    const scene = new OwnScene(stage, ANIMATIONS['flame-charge'], silent);

    scene.show(0.8);

    const layers = [...stage.root.children]
      .filter((it): it is HTMLElement => it instanceof HTMLElement && !!it.style.zIndex)
      .map((it) => `${it.className} ${it.style.zIndex}`);
    expect({
      layers,
      attacker: stage.attacker.style.transform,
      hit: stage.defender.style.transform,
      ghosts: stage.root.querySelectorAll('.own-cover img').length,
    }).toMatchSnapshot();
    // jsdom does not know `calc` in the picture behind, which trembles as much
    expect(stage.root.querySelector<HTMLElement>('.own-front')!.style.translate).toMatch(/px$/);
    scene.remove();
  });

  it('ripples the air and tints the Pokémon', () => {
    const stage = battleStage();
    const scene = new OwnScene(stage, ANIMATIONS['overheat'], silent);

    scene.show(0.7);

    expect(stage.attacker.style.filter).toMatch(/url\("#own-\d+-tint-0"\)/);
    expect(Number(stage.root.querySelector('feFuncR')!.getAttribute('slope'))).toBeLessThan(0);
    expect(stage.root.querySelector('feColorMatrix')!.getAttribute('values')).not.toMatch(/^1 0 0/);
    scene.remove();
  });

  it('with calm motion shows the effect and leaves the Pokémon and the scene still', () => {
    for (const id of ['flame-charge', 'overheat', 'fire-punch']) {
      const stage = battleStage();
      const { attacker, defender, root } = stage;
      const scene = new OwnScene(stage, ANIMATIONS[id], { ...silent, calm: true });
      for (let t = 0; t < ANIMATIONS[id].duration; t += PICTURE) {
        scene.show(t);
        const flash = [...root.querySelectorAll<HTMLElement>('.own-cover')].at(-1)!;
        expect([
          attacker.style.transform,
          defender.style.transform,
          root.querySelector<HTMLElement>('.own-front')!.style.translate ?? '',
          flash.style.opacity,
          root.querySelectorAll('.own-cover img').length,
        ]).toEqual(['', '', '', '0', 0]);
      }
      scene.remove();
    }
    expect(canvas.drawn()).toBeGreaterThan(100);
  });

  it('finds the Pokémon where they are, on wide scenes and on phones', () => {
    const { place } = new OwnScene(battleStage(), ANIMATIONS['ember'], silent);
    expect(place).toMatchSnapshot();

    const small = battleStage({ attackerIsRival: true });
    Object.defineProperty(small.root, 'clientWidth', { value: 366 });
    Object.defineProperty(small.attacker, 'naturalWidth', { value: 100 });
    Object.defineProperty(small.attacker, 'naturalHeight', { value: 80 });
    const phone = new OwnScene(small, ANIMATIONS['ember'], silent).place;
    // 1 dot of 1.5 units takes 2 pixels, and the sprite only fills 64 of the 80 pixels of its place
    expect([phone.w, phone.dir, phone.attacker.h, phone.attacker.foot]).toEqual([
      274.5, -1, 48, 255,
    ]);
  });

  it('shows nothing, but ends, where there is no canvas', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const stage = battleStage();
    const scene = new OwnScene(stage, ANIMATIONS['ember'], silent);
    const playback = scene.play();
    expect(stage.root.querySelector('canvas')).toBeNull();
    playback.cancel();
    await playback.finished;
  });
});
