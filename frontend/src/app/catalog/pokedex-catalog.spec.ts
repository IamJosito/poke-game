import {
  hasSpecies,
  learnableMoves,
  loadCatalog,
  loadCommonCatalog,
  loadSpeciesTypes,
  movesUpTo,
} from './pokedex-catalog';
import { SPECIES_COUNT } from './species';
import { loadWholeCatalog } from '../testing/catalog';

describe('pokedex catalog', () => {
  it('brings only the parts a screen needs', async () => {
    const types = await loadSpeciesTypes();
    expect(Object.keys(types)).toHaveLength(SPECIES_COUNT);

    const common = await loadCommonCatalog();
    expect(common.species).toBe(types);
    expect(Object.keys(common).sort()).toEqual(['abilities', 'moves', 'natures', 'species']);

    // One the game does not have asks for no generation. Another spec may have loaded them already
    const rest = await loadCatalog([999999]);
    expect(hasSpecies(rest, 999999)).toBe(false);
    expect(rest.moves).toBe(common.moves);

    const [catalog, same] = await Promise.all([loadCatalog([1]), loadCatalog([25])]);
    expect(hasSpecies(catalog, 151)).toBe(true);
    expect(same).toBe(catalog);
    expect(await loadCatalog([])).toBe(catalog);
  });

  it('has the data of every species, move, nature and ability', async () => {
    const catalog = await loadWholeCatalog();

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
    expect(await loadWholeCatalog()).toBe(catalog);
  });

  it('describes every ability and what it does in both languages, without the overworld', async () => {
    const { abilities } = await loadWholeCatalog();

    for (const [id, { desc, effect }] of Object.entries(abilities)) {
      for (const text of [desc.es, desc.en, effect.es, effect.en]) {
        expect(text, id).toBeTruthy();
      }
      expect(effect.es + effect.en, id).not.toMatch(/overworld:/i);
    }
  });

  it('lists the moves a species learns by level up to one', async () => {
    const catalog = await loadWholeCatalog();

    expect(movesUpTo(catalog, 1, 5)).toEqual(['tackle', 'growl', 'vine-whip']);
    expect(movesUpTo(catalog, 1, 6)).toContain('growth');
    expect(movesUpTo(catalog, 999999, 50)).toEqual([]);
  });

  it('lists all a species can be taught and how, with the ones it already knows', async () => {
    const catalog = await loadWholeCatalog();
    const way = (speciesId: number, level: number, id: string, keep: string[] = []) =>
      learnableMoves(catalog, speciesId, level, keep).find((move) => move.id === id);

    expect(way(1, 5, 'vine-whip')).toEqual({ id: 'vine-whip', method: 'level', level: 3 });
    expect(way(1, 5, 'sleep-powder')).toBeUndefined();
    expect(way(1, 15, 'sleep-powder')).toEqual({ id: 'sleep-powder', method: 'level', level: 15 });
    expect(way(6, 36, 'air-slash')).toEqual({ id: 'air-slash', method: 'level', level: 0 });
    // Without a level, however low its own is
    expect(way(1, 2, 'sludge-bomb')).toEqual({ id: 'sludge-bomb', method: 'machine', level: null });
    expect(way(1, 2, 'synthesis')).toEqual({ id: 'synthesis', method: 'tutor', level: null });
    expect(way(1, 2, 'petal-dance')).toEqual({ id: 'petal-dance', method: 'egg', level: null });
    // From Bulbasaur and from Pichu, which is not in the game; Venusaur knows Petal Dance by level
    expect(way(2, 16, 'petal-dance')).toEqual({ id: 'petal-dance', method: 'egg', level: null });
    expect(way(3, 32, 'petal-dance')).toEqual({ id: 'petal-dance', method: 'level', level: 1 });
    expect(way(3, 32, 'sludge')).toEqual({ id: 'sludge', method: 'egg', level: null });
    expect(way(25, 5, 'flail')).toEqual({ id: 'flail', method: 'egg', level: null });
    expect(way(26, 5, 'flail')).toEqual({ id: 'flail', method: 'egg', level: null });
    // Neither what it never learns nor what is disabled, unless it knows it
    expect(way(1, 100, 'surf')).toBeUndefined();
    expect(way(1, 100, 'helping-hand')).toBeUndefined();
    expect(way(1, 5, 'surf', ['surf'])).toEqual({ id: 'surf', method: null, level: null });
    expect(way(1, 5, 'sleep-powder', ['sleep-powder'])?.level).toBe(15);
    expect(learnableMoves(catalog, 999999, 50)).toEqual([]);
  });

  it('offers each move once, with its name and description in both languages', async () => {
    const catalog = await loadWholeCatalog();

    for (const species of Object.keys(catalog.species)) {
      const ids = learnableMoves(catalog, Number(species), 100).map(({ id }) => id);
      expect(new Set(ids).size, species).toBe(ids.length);
      expect(
        ids.filter((id) => !catalog.moves[id]),
        species,
      ).toEqual([]);
    }
    for (const [id, { es, en, desc }] of Object.entries(catalog.moves)) {
      expect(es && en && desc.es && desc.en, id).toBeTruthy();
    }
  });
});
