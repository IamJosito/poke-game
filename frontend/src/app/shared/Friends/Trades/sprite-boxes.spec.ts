import { SPECIES_COUNT } from '../../../catalog/species';
import { SPRITE_BOXES } from './sprite-boxes';

describe('sprite boxes', () => {
  it('has one for every species, inside its sprite', () => {
    expect(SPRITE_BOXES).toHaveLength(SPECIES_COUNT);
    for (const [index, [left, top, width, height]] of SPRITE_BOXES.entries()) {
      expect(Math.min(left, top), `${index + 1}`).toBeGreaterThanOrEqual(0);
      expect(Math.min(width, height), `${index + 1}`).toBeGreaterThan(0);
      expect(Math.max(left + width, top + height), `${index + 1}`).toBeLessThanOrEqual(96);
    }
    expect(SPRITE_BOXES[0]).toEqual([28, 30, 35, 33]);
  });
});
