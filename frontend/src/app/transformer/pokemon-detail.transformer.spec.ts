import { apiAbilities, apiEvolutionChain, apiPokemon, apiSpecies } from '../testing/pokemon-detail';
import { toPokemonDetail, toSpriteSets } from './pokemon-detail.transformer';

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

  it('offers no sprites when the API has none', () => {
    expect(toSpriteSets({})).toEqual([]);
  });
});
