import { BALLS } from '../Minigames/CircleCatch/balls/ball-catalog';
import { priceOf } from './shop-catalog';
import data from './ball-effects.json';
import {
  DEFAULT_EFFECT,
  DEFAULT_EFFECT_ID,
  EFFECT_LEVELS,
  EFFECTS,
  effectOf,
} from './effect-catalog';

describe('effect catalog', () => {
  it('has an effect for each ball of the catalog, by level', () => {
    expect(EFFECTS.map(({ id }) => id)).toEqual(BALLS.map(({ name }) => name));
    expect(EFFECTS.map(({ id, level }) => `${id}:${level}`)).toMatchSnapshot();
  });

  it('charges and pays by level, as the JSON that the server is compared with says', () => {
    expect(data.prices).toEqual({ '0': 0, '1': 6000, '2': 15000, '3': 30000 });
    expect(data.bonus).toEqual({ '0': 0, '1': 25, '2': 50, '3': 75 });
    for (const effect of EFFECTS) {
      const level = `${effect.level}` as keyof typeof data.prices;
      expect(effect.price).toBe(data.prices[level]);
      expect(effect.bonus).toBe(data.bonus[level]);
      expect(priceOf('effect', effect.id)).toBe(data.prices[level]);
    }
    expect(EFFECT_LEVELS.every((level) => EFFECTS.some((effect) => effect.level === level))).toBe(
      true,
    );
  });

  it('starts every ball with the parabola of the Poké Ball, which costs nothing', () => {
    expect(DEFAULT_EFFECT_ID).toBe('poke-ball');
    expect(DEFAULT_EFFECT).toMatchObject({ level: 0, price: 0, bonus: 0 });
    expect(effectOf('ultra-ball')?.level).toBe(2);
    expect(effectOf('nope')).toBeNull();
    expect(effectOf(null)).toBeNull();
  });
});
