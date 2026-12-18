// Writes the names the Data modal of the Box shows, in Spanish and English, from the Pokédex of the
// backend: the types of each species, the natures with the stat they raise and lower, the abilities
// and the moves with their type. Run it with `node scripts/pokedex-catalog.mjs` after
// `scripts/pokedex-data.mjs`.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const INPUT = fileURLToPath(
  new URL('../backend/src/main/resources/pokedex/pokedex.json', import.meta.url),
);
const OUTPUT = fileURLToPath(
  new URL('../frontend/src/app/Box/PokemonData/pokedex-catalog.json', import.meta.url),
);

const pokedex = JSON.parse(await readFile(INPUT, 'utf8'));

const catalog = {
  species: Object.fromEntries(pokedex.species.map(({ id, types }) => [id, types])),
  natures: Object.fromEntries(
    pokedex.natures.map(({ id, name, increased, decreased }) => [
      id,
      { es: name.es, en: name.en, up: increased, down: decreased },
    ]),
  ),
  abilities: Object.fromEntries(
    pokedex.abilities.map(({ id, name }) => [id, { es: name.es, en: name.en }]),
  ),
  moves: Object.fromEntries(
    pokedex.moves.map(({ id, name, type }) => [id, { es: name.es, en: name.en, type }]),
  ),
};

await writeFile(OUTPUT, `${JSON.stringify(catalog)}\n`);
console.log(`Wrote ${OUTPUT}`);
