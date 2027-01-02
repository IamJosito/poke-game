import { throwAnimation, BALLS } from './balls/ball-catalog';
import { SPARKLE_EFFECT } from '../../Shop/effect-catalog';
import { snapshotHtml } from '../../testing/html';
import {
  clearSparkles,
  SPARKLE_COLORS,
  sparkleBurst,
  sparkleRing,
  sparkleTrail,
} from './sparkle-throw';

/** Puts an element at a place of the page, which jsdom does not lay out */
function place(element: Element, left: number, top: number, width: number, height: number) {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(left, top, width, height));
}

describe('Sparkle throw', () => {
  /** A scene as wide and tall as given, with the ball in the middle of it */
  function setup(width = 1000, height = 500) {
    const scene = document.createElement('div');
    const before = document.createElement('div');
    const ball = document.createElement('div');
    scene.append(before, ball);
    place(before, 0, 0, width, height);
    place(ball, width / 2 - 20, height / 2 - 20, 40, 40);
    return { scene, before, ball, layer: { before } };
  }

  it('keeps its own colours, whatever the ball thrown', () => {
    const animation = throwAnimation(BALLS[2], SPARKLE_EFFECT.ball);

    expect(animation.colors).toEqual([...SPARKLE_COLORS]);
    expect(animation.sparkle).toBe(true);
    expect(animation.trail).toBe(false);
  });

  it('leaves a glow and a star where the ball is, under the ball', () => {
    const { scene, ball, layer } = setup();

    const drawn = sparkleTrail(layer, ball, 0);

    expect(drawn.map((element) => element.dataset['sparkle'])).toEqual(['glow', 'star']);
    expect(scene.lastElementChild).toBe(ball);
    expect(drawn[0].style.left).toBe('50%');
    expect(drawn[0].style.width).toBe('20px');
    expect(snapshotHtml(scene)).toMatchSnapshot();
  });

  it('bursts around what was hit with its ring and six stars', () => {
    const { scene, ball, layer } = setup();

    const drawn = sparkleBurst(layer, ball);

    expect(drawn).toHaveLength(8);
    expect(drawn[0].style.width).toBe('380px');
    expect(snapshotHtml(scene)).toMatchSnapshot();
  });

  it('draws a ring where the ball landed, with five stars', () => {
    const { scene, ball, layer } = setup();

    const drawn = sparkleRing(layer, ball);

    expect(drawn).toHaveLength(6);
    expect(drawn[0].style.width).toBe('200px');
    expect(snapshotHtml(scene)).toMatchSnapshot();
  });

  it('takes the sizes of a phone on a narrow scene, and smaller ones on a low one', () => {
    const phone = setup(390, 500);
    expect(sparkleBurst(phone.layer, phone.ball)[0].style.width).toBe('270px');
    expect(sparkleRing(phone.layer, phone.ball)[0].style.width).toBe('150px');

    const low = setup(1000, 220);
    expect(sparkleBurst(low.layer, low.ball)[0].style.width).toBe('190px');
  });

  it('takes off the scene everything it drew', () => {
    const { scene, ball, layer } = setup();
    sparkleBurst(layer, ball);

    clearSparkles(scene);

    expect(scene.children).toHaveLength(2);
  });
});
