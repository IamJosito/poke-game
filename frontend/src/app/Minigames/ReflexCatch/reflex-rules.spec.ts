import { MIN_JUMP, nextSpot, REFLEX_LEVELS, Spot, WAIT_MS, waitMs } from './reflex-rules';

describe('reflex rules', () => {
  it('makes rarer Pokémon quicker and smaller, and asks for more taps', () => {
    const { common, uncommon, rare, legendary } = REFLEX_LEVELS;
    const levels = [common, uncommon, rare, legendary];

    for (const [index, level] of levels.slice(1).entries()) {
      expect(level.visibleMs).toBeLessThan(levels[index].visibleMs);
      expect(level.size).toBeLessThan(levels[index].size);
      expect(level.appearances).toBeGreaterThan(levels[index].appearances);
    }
    // Still comfortable to touch
    expect(legendary.size).toBeGreaterThanOrEqual(44);
    expect(REFLEX_LEVELS).toMatchSnapshot();
  });

  it('keeps the Pokémon hidden for a random while', () => {
    expect(waitMs(() => 0)).toBe(WAIT_MS.min);
    expect(waitMs(() => 1)).toBe(WAIT_MS.max);
  });

  it('always shows up inside the scene and away from the previous place', () => {
    let previous: Spot = nextSpot(null, () => 0.5);
    expect(previous).toEqual({ x: 0.5, y: 0.5 });

    for (const roll of [0, 0.25, 0.5, 0.75, 0.999, 0.999, 0]) {
      const spot = nextSpot(previous, () => roll);

      expect(spot.x).toBeGreaterThanOrEqual(0);
      expect(spot.x).toBeLessThan(1);
      expect(Math.abs(spot.x - previous.x)).toBeGreaterThanOrEqual(MIN_JUMP - 1e-9);
      expect(spot.y).toBe(roll);
      previous = spot;
    }
  });
});
