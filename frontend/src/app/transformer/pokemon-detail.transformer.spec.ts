import { apiAbilities, apiEvolutionChain, apiPokemon, apiSpecies } from '../testing/pokemon-detail';
import { toEvolutionStages, toPokemonDetail, toSpriteSets } from './pokemon-detail.transformer';

describe('pokemon detail transformer', () => {
  it('builds the detail from the API responses', () => {
    const detail = toPokemonDetail(apiPokemon(), apiSpecies(), apiEvolutionChain(), apiAbilities());

    expect(detail.description).toEqual({
      en: 'It stores electricity in its cheeks.',
      es: 'Almacena electricidad.',
    });
    expect(detail.evolutionStages).toEqual([[1], [2, 3]]);
    expect(detail).toMatchSnapshot();
  });

  it('marks the genderless pokemon and falls back to English', () => {
    const species = { ...apiSpecies(-1), genera: [] };

    const detail = toPokemonDetail(apiPokemon(), species, apiEvolutionChain(), apiAbilities());

    expect(detail.femaleRatio).toBeNull();
    expect(detail.genus).toEqual({ en: '', es: '' });
    expect(detail.abilities[1].name).toEqual({ en: 'lightning-rod', es: 'lightning-rod' });
  });

  it('leaves each one alone when there is no way to evolve from one into the other', () => {
    const { chain } = apiEvolutionChain();
    const [first] = chain.evolves_to;
    const [second, third] = first.evolves_to;
    // As PokeAPI has Phione and Manaphy
    const hatched = {
      chain: { ...first, evolves_to: [{ ...second, evolution_details: [] }] },
    };
    expect(toEvolutionStages(hatched, 1)).toEqual([[1]]);
    expect(toEvolutionStages(hatched, 2)).toEqual([[2]]);

    // The rest of the line is still there
    const branched = {
      chain: { ...first, evolves_to: [{ ...second, evolution_details: [] }, third] },
    };
    expect(toEvolutionStages(branched, 1)).toEqual([[1], [3]]);
    expect(toEvolutionStages(branched, 3)).toEqual([[1], [3]]);
    expect(toEvolutionStages(branched, 2)).toEqual([[2]]);
  });

  it('offers no sprites when the API has none', () => {
    expect(toSpriteSets({})).toEqual([]);
  });
});
