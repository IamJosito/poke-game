import { loadCatalog, movesUpTo } from './pokedex-catalog';

describe('pokedex catalog', () => {
  it('has the data of every species, move, nature and ability', async () => {
    const catalog = await loadCatalog();

    expect(catalog.species['1']).toEqual(['grass', 'poison']);
    expect(Object.keys(catalog.natures)).toHaveLength(25);
    expect(catalog.speciesAbilities['1']).toEqual(['overgrow', 'chlorophyll']);
    expect(catalog.moves['vine-whip']).toMatchSnapshot();
    expect(catalog.learnsets['1'].slice(0, 4)).toEqual([
      ['tackle', 1],
      ['growl', 1],
      ['vine-whip', 3],
      ['growth', 6],
    ]);
    expect(await loadCatalog()).toBe(catalog);
  });

  it('describes every ability and what it does in both languages, without the overworld', async () => {
    const { abilities } = await loadCatalog();

    for (const [id, { desc, effect }] of Object.entries(abilities)) {
      for (const text of [desc.es, desc.en, effect.es, effect.en]) {
        expect(text, id).toBeTruthy();
      }
      expect(effect.es + effect.en, id).not.toMatch(/overworld:/i);
    }
  });

  it('lists the moves a species learns up to a level, and the ones it keeps', async () => {
    const catalog = await loadCatalog();

    expect(movesUpTo(catalog, 1, 5)).toEqual(['tackle', 'growl', 'vine-whip']);
    expect(movesUpTo(catalog, 1, 6)).toContain('growth');
    expect(movesUpTo(catalog, 1, 5, ['ember', 'tackle'])).toEqual([
      'ember',
      'tackle',
      'growl',
      'vine-whip',
    ]);
    expect(movesUpTo(catalog, 999999, 50)).toEqual([]);
  });
});
