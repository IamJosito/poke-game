import { gsap } from 'gsap';
import { battleStage } from '../../../testing/battle-stage';
import { fakeCanvas } from '../../../testing/fake-canvas';
import { playAt } from '../../game-speed';
import { EFFECTS } from './effects';
import { OwnMove } from './frame';
import { OWN_FILES } from './moves';
import { OwnScene } from './own-scene';

const PICTURE = 1 / 30;

/** Every own animation there is: the effects and the moves of each type */
const GROUPS: Record<string, Record<string, OwnMove>> = { effects: EFFECTS };
for (const [type, { load }] of Object.entries(OWN_FILES)) {
  GROUPS[type] = (await load()).default;
}
const ANIMATIONS: Record<string, OwnMove> = Object.assign({}, ...Object.values(GROUPS));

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

  /** Plays it picture by picture, and gives the real seconds it takes and the pictures drawn */
  function watch(scene: OwnScene, longest = 5) {
    const show = vi.spyOn(scene, 'show');
    const root = document.body;
    const from = gsap.ticker.time;
    let seconds = 0;
    scene.play();
    while (root.querySelector('.own-front') && seconds < longest) {
      seconds += PICTURE / 2;
      gsap.ticker.time = from + seconds;
      gsap.updateRoot(gsap.ticker.time);
    }
    return { seconds, pictures: show.mock.calls.length };
  }

  const silent = { calm: false, sound: () => () => undefined };

  describe.each([1, 1.5, 2])('at x%s', (speed) => {
    it.each(
      Object.keys(GROUPS).flatMap((group) => [false, true].map((rival) => [group, rival] as const)),
    )('plays every animation of %s, by the rival: %s', (group, attackerIsRival) => {
      playAt(speed);
      const wrong: string[] = [];

      for (const [id, animation] of Object.entries(GROUPS[group])) {
        const stage = battleStage({ attackerIsRival });
        const before = stage.root.outerHTML;
        const sounds: string[] = [];
        const scene = new OwnScene(stage, animation, {
          calm: false,
          sound: (sound) => {
            sounds.push(sound);
            return () => undefined;
          },
        });
        const { seconds, pictures } = watch(scene);
        const expected = animation.duration / speed;

        if (Math.abs(seconds - expected) > PICTURE) {
          wrong.push(`${id} lasts ${seconds} and not ${expected}`);
        }
        if (Math.abs(pictures - expected / PICTURE) > 3) {
          wrong.push(`${id} draws ${pictures} pictures in ${expected} s`);
        }
        if (sounds.join() !== animation.sounds.map(([, sound]) => sound).join()) {
          wrong.push(`${id} sounds like ${sounds}`);
        }
        if (stage.root.outerHTML.replaceAll(' style=""', '') !== before) {
          wrong.push(`${id} leaves ${stage.root.outerHTML}`);
        }
        stage.root.remove();
      }

      expect(wrong).toEqual([]);
      expect(canvas.wrong).toEqual([]);
      expect(canvas.drawn()).toBeGreaterThan(100);
    });
  });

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
