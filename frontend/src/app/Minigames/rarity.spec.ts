import { RARITY_COLORS, rarityKey, rarityOf } from './rarity';

describe('rarity', () => {
  it('ranks the species by how hard they are to catch', () => {
    const species = [
      { id: 16, captureRate: 255 },
      { id: 25, captureRate: 150 },
      { id: 17, captureRate: 120 },
      { id: 1, captureRate: 45 },
      { id: 150, captureRate: 3 },
    ];
    const ranked = species.map(({ id, captureRate }) => rarityOf(id, captureRate));

    expect(ranked).toEqual(['common', 'common', 'uncommon', 'rare', 'legendary']);
    expect(ranked.map(rarityKey)).toMatchSnapshot();
    expect(new Set(Object.values(RARITY_COLORS)).size).toBe(4);
  });
});
