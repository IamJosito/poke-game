/**
 * The species of each generation, among [species], as `[number, species]` pairs. A generation with
 * none in the game yet is left out, and a species of no generation is an error: its line is missing.
 */
export function splitByGeneration(species, generations) {
  const lost = species.filter(
    ({ id }) => !generations.some(({ first, last }) => id >= first && id <= last),
  );
  if (lost.length) {
    throw new Error(`No generation in generations.json has the species ${lost[0].id}`);
  }
  return generations
    .map(({ number, first, last }) => [
      number,
      species.filter(({ id }) => id >= first && id <= last),
    ])
    .filter(([, own]) => own.length);
}
