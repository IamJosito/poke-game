import catalog from '../../../../catalog/pokedex-catalog.json';
import { MOVE_SOUNDS } from '../../../../sound/move-sounds';
import { frameAt, OwnMove, SCENERY } from '../frame';
import { SCENERIES } from '../scenery';
import { ABILITIES } from './index';

/** Those of items, whose banner comes with that of the item, and those of double battles, which do nothing */
const WAITING = [
  'friend-guard',
  'frisk',
  'gluttony',
  'harvest',
  'healer',
  'pickup',
  'sticky-hold',
  'unburden',
  'unnerve',
];

describe('the own animations of the abilities', () => {
  it('are those of every ability of the game that does something, and each one sounds', () => {
    const known = Object.keys(catalog.abilities).filter((id) => !WAITING.includes(id));
    expect(known).toHaveLength(105);
    expect(Object.keys(ABILITIES).sort()).toEqual(known.sort());

    for (const { duration, sounds } of Object.values<OwnMove>(ABILITIES)) {
      expect(sounds.length).toBeGreaterThan(0);
      for (const [at, sound] of sounds) {
        expect(MOVE_SOUNDS).toContain(sound);
        expect(at).toBeLessThan(duration);
      }
    }
  });

  it('last and sound as designed', () => {
    expect(
      Object.entries<OwnMove>(ABILITIES).map(
        ([id, { duration, sounds }]) =>
          `${id} ${duration}: ${sounds.map(([at, sound]) => `${sound} ${at}`).join(', ')}`,
      ),
    ).toMatchSnapshot();
  });

  it('leave the sun of Drought as it stays on the scene, whatever its size', () => {
    const { draw, duration } = ABILITIES.drought;
    const sun = frameAt(() => undefined, duration, SCENERY);
    SCENERIES.sun.draw(duration, 1, sun);
    const [x, y, r] = sun.front.sun[0];

    const wide = frameAt(draw, duration, SCENERY);
    expect(wide.front.sun).toEqual(sun.front.sun);
    expect(wide.back.ln).toEqual(sun.back.ln);
    expect(wide.wash).toEqual(sun.wash);

    // On a phone the scene is covered from side to side, and what does not fit is cut off
    const phone = frameAt(draw, duration, { ...SCENERY, w: 280, h: 476 });
    const [px, py, pr] = phone.front.sun[0];
    expect([px, py, pr]).toEqual([(280 - 1024) / 2 + x * 2, y * 2, r * 2]);
  });
});
