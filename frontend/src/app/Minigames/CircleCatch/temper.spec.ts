import { LEGENDARIES } from '../../catalog/species';
import { Temper, temperOf, wildPosition } from './temper';

const TEMPERS: Temper[] = ['calm', 'restless', 'wild', 'legendary'];
const TIMES = Array.from({ length: 400 }, (_, i) => i / 20);

describe('temper', () => {
  it('makes rare species wilder, and legendary ones the wildest', () => {
    expect([255, 150, 149, 60, 59, 3].map((rate) => temperOf(19, rate))).toEqual([
      'calm',
      'calm',
      'restless',
      'restless',
      'wild',
      'wild',
    ]);
    expect(LEGENDARIES.map((id) => temperOf(id, 45))).toEqual(
      Array(LEGENDARIES.length).fill('legendary'),
    );
  });

  it('moves more the wilder the pokemon, without leaving its room', () => {
    const travelled = TEMPERS.map((temper) => {
      const path = TIMES.map((time) => wildPosition(temper, 80, time));
      expect(path.every(({ x, y }) => Math.abs(x) <= 1 && Math.abs(y) <= 1)).toBe(true);
      return path
        .slice(1)
        .reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.y - path[i].y), 0);
    });

    expect(travelled).toEqual([...travelled].sort((a, b) => a - b));
    expect(
      TEMPERS.map((temper) => {
        const { x, y } = wildPosition(temper, 80, 2);
        return `${temper} ${x.toFixed(3)} ${y.toFixed(3)}`;
      }),
    ).toMatchSnapshot();
  });

  it('moves without jumps, even the fastest pokemon from one frame to the next', () => {
    const frames = Array.from({ length: 60 * 60 }, (_, i) => i / 60);
    for (const temper of TEMPERS) {
      const path = frames.map((time) => wildPosition(temper, 160, time));
      const steps = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y));
      expect(Math.max(...steps), temper).toBeLessThan(0.17);
    }
  });

  it('moves faster species sooner', () => {
    expect(wildPosition('calm', 160, 1)).toEqual(wildPosition('calm', 999, 1));
    expect(wildPosition('calm', 160, 1).x).toBeGreaterThan(wildPosition('calm', 20, 1).x);
  });
});
