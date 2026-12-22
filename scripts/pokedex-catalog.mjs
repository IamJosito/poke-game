// Writes the names the Data modal of the Box shows, in Spanish and English, from the Pokédex of the
// backend: the types and base stats of each species, the natures with the stat they raise and lower,
// the abilities and the moves with their type, class, power, accuracy, PP and description, plus what
// each species learns by level and the abilities it can have. Run it with
// `node scripts/pokedex-catalog.mjs` after `scripts/pokedex-data.mjs`.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const INPUT = fileURLToPath(
  new URL(
    "../backend/src/main/resources/pokedex/pokedex.json",
    import.meta.url,
  ),
);
// Moves nobody learns, as the battles cannot play them
const DISABLED = fileURLToPath(
  new URL(
    "../backend/src/main/resources/pokedex/disabled-moves.json",
    import.meta.url,
  ),
);
const OUTPUT = fileURLToPath(
  new URL("../frontend/src/app/catalog/pokedex-catalog.json", import.meta.url),
);

const pokedex = JSON.parse(await readFile(INPUT, "utf8"));

const disabled = new Set(JSON.parse(await readFile(DISABLED, "utf8")));

const catalog = {
  species: Object.fromEntries(
    pokedex.species.map(({ id, types }) => [id, types]),
  ),
  // HP, attack, defense, special attack, special defense and speed
  baseStats: Object.fromEntries(
    pokedex.species.map(({ id, baseStats }) => [
      id,
      [
        baseStats.hp,
        baseStats.attack,
        baseStats.defense,
        baseStats.specialAttack,
        baseStats.specialDefense,
        baseStats.speed,
      ],
    ]),
  ),
  natures: Object.fromEntries(
    pokedex.natures.map(({ id, name, increased, decreased }) => [
      id,
      { es: name.es, en: name.en, up: increased, down: decreased },
    ]),
  ),
  abilities: Object.fromEntries(
    pokedex.abilities.map(({ id, name, description, effect }) => [
      id,
      { es: name.es, en: name.en, desc: description, effect },
    ]),
  ),
  moves: Object.fromEntries(
    pokedex.moves.map(
      ({ id, name, type, damageClass, power, accuracy, pp, description }) => [
        id,
        {
          es: name.es,
          en: name.en,
          type,
          cls: damageClass,
          power,
          accuracy,
          pp,
          desc: description,
        },
      ],
    ),
  ),
  // The abilities each species can have, the hidden one last
  speciesAbilities: Object.fromEntries(
    pokedex.species.map(({ id, abilities }) => [
      id,
      [...abilities].sort((a, b) => a.hidden - b.hidden).map(({ id }) => id),
    ]),
  ),
  // What each species learns by level: [move, level] pairs, in the order of the Pokédex
  learnsets: Object.fromEntries(
    pokedex.species.map(({ id, moves }) => [
      id,
      moves
        .filter((move) => !disabled.has(move.id))
        .map((move) => [move.id, move.level]),
    ]),
  ),
};

await writeFile(OUTPUT, `${JSON.stringify(catalog)}\n`);
console.log(`Wrote ${OUTPUT}`);
