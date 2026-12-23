import { gsap } from 'gsap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playAt } from '../shared/game-speed';
import { ABILITIES } from '../shared/BattleAnimations/own/abilities';
import { EFFECTS } from '../shared/BattleAnimations/own/effects';
import { OwnMove } from '../shared/BattleAnimations/own/frame';
import { OWN_FILES } from '../shared/BattleAnimations/own/moves';
import { OwnScene } from '../shared/BattleAnimations/own/own-scene';
import { battleStage } from './battle-stage';
import { fakeCanvas } from './fake-canvas';

const PICTURE = 1 / 30;

/** Every own animation there is: the effects, the abilities and the moves of any type */
export const OWN_ANIMATIONS: Record<string, OwnMove> = Object.assign(
  { ...EFFECTS },
  Object.fromEntries(
    Object.entries(ABILITIES).map(([id, animation]) => [`ability ${id}`, animation]),
  ),
  ...(await Promise.all(Object.values(OWN_FILES).map(({ load }) => load()))).map(
    (file) => file.default,
  ),
);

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

/**
 * Plays every own animation at a speed, both ways, and checks how long they last, how they sound
 * and that they leave nothing. They are many: each speed has its own spec, to run at the same time,
 * and each animation its own test, so that none takes longer as there are more
 */
export function playsEveryAnimation(speed: number): void {
  describe(`the own animations at x${speed}`, () => {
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

    it.each(Object.entries(OWN_ANIMATIONS))('plays %s both ways', (id, animation) => {
      playAt(speed);
      const wrong: string[] = [];

      for (const attackerIsRival of [false, true]) {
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
}
