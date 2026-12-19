import { gsap } from 'gsap';
import { battleStage } from '../../testing/battle-stage';
import { DESIGN_MOVE_ANIMS, DESIGN_STATUS_ANIMS } from './design-anims';
import { ShowdownScene } from './scene';
import { AnimData } from './scene-types';
import { BattleEffects } from './showdown/anims';

describe('the animations of the design', () => {
  afterEach(() => {
    gsap.globalTimeline.clear();
    document.body.innerHTML = '';
  });

  /** Every step of an animation: when it starts, how long it lasts and where it goes */
  function steps(animation: AnimData) {
    const scene = new ShowdownScene(battleStage(), BattleEffects, { calm: false });
    scene.run(animation);
    return scene.timeline.getChildren().map((child) => {
      const tween = child as gsap.core.Tween;
      // GSAP's own bookkeeping says nothing about what is seen
      const { ease, duration, parent, overwrite, delay, repeat, immediateRender, ...vars } =
        tween.vars;
      const target = tween.targets()[0] as Element | undefined;
      const values = Object.entries(vars)
        .filter(([, value]) => typeof value !== 'function')
        .map(([key, value]) => `${key}=${typeof value === 'number' ? +value.toFixed(1) : value}`);
      return [
        target?.getAttribute?.('src')?.split('/').pop() ?? '',
        +tween.startTime().toFixed(3),
        +tween.duration().toFixed(3),
        values.join(' '),
      ].join(' | ');
    });
  }

  it.each(Object.entries({ ...DESIGN_MOVE_ANIMS, ...DESIGN_STATUS_ANIMS }))('%s', (_, anim) => {
    expect(steps(anim)).toMatchSnapshot();
  });
});
