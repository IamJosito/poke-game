import {
  BreedingData,
  Parent,
  breedingBlock,
  hatchBattles,
  loadBreeding,
  offspringSpecies,
  speciesBlock,
} from './breeding';
import cases from './breeding-cases.json';
import { SPECIES_COUNT } from './species';

const GENDERS = ['male', 'female', null] as const;

/** The outcome of every couple of any species and gender, as the server adds them up too */
function everyCouple(data: BreedingData) {
  const parents: Parent[] = Object.keys(data).flatMap((id) =>
    GENDERS.map((gender) => ({ pokemonId: Number(id), gender })),
  );
  const couples: Record<string, number> = {};
  const born = new Set<number>();
  let offspringSum = 0;
  for (const first of parents) {
    for (const second of parents) {
      const block = breedingBlock(data, first, second);
      couples[block ?? 'breed'] = (couples[block ?? 'breed'] ?? 0) + 1;
      if (!block) {
        for (const id of offspringSpecies(data, first, second)) {
          born.add(id);
          offspringSum += id;
        }
      }
    }
  }
  return { couples, born: born.size, offspringSum };
}

describe('breeding', () => {
  let data: BreedingData;

  beforeAll(async () => {
    data = await loadBreeding();
  });

  it('has every species of the game, and brings them once', async () => {
    expect(Object.keys(data)).toHaveLength(SPECIES_COUNT);
    expect(await loadBreeding()).toBe(data);
    expect(data[25]).toMatchSnapshot();
  });

  it('tells which species breed with nobody', () => {
    expect(speciesBlock(data, 172)).toBe('baby');
    expect(speciesBlock(data, 150)).toBe('cannot-breed');
    expect(speciesBlock(data, 25)).toBeNull();
  });

  it.each(cases.cases)('$name', ({ parents, block, offspring }) => {
    const [first, second] = parents as Parent[];
    expect(breedingBlock(data, first, second)).toBe(block);
    expect(breedingBlock(data, second, first)).toBe(block);
    expect(offspringSpecies(data, first, second)).toEqual(offspring);
  });

  it('asks for a fifth of the official cycles, in battles', () => {
    for (const [id, battles] of Object.entries(cases.hatchBattles)) {
      expect(hatchBattles(data, Number(id)), id).toBe(battles);
    }
    expect(hatchBattles({ 1: { groups: [], cycles: 2 } }, 1)).toBe(1);
  });

  it('answers as the server for every couple', () => {
    expect(everyCouple(data)).toEqual(cases.everyCouple);
  });
});
